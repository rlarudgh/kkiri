# 08. 모바일 앱 (Expo)

> **1차는 웹뷰 셸이다(ADR-0006).** 아래 "웹뷰 셸" 절이 현재 구현(`apps/mobile`)이고, 그 뒤의 화면·SecureStore·푸시 설계는 2차 이후 네이티브 기능을 붙일 때 참고한다.

## 웹뷰 셸 (`apps/mobile`, 1차)

Expo SDK 58 + `react-native-webview`. 화면은 웹뷰 하나이고 `@kkiri/*` 패키지를 쓰지 않는다.

| 파일                     | 역할                                                                      |
| ------------------------ | ------------------------------------------------------------------------- |
| `App.tsx`                | SafeArea, 상태바, 첫 로드까지 스플래시 유지                               |
| `src/kkiri-web-view.tsx` | 웹뷰, 이동 가로채기, Android 뒤로가기, 오류 화면                          |
| `src/routing.ts`         | `classify(url)` → `web` / `github-login` / `external` (단위 테스트)       |
| `src/login.ts`           | 시스템 인증 창 + PKCE + `/auth/mobile/exchange`                           |
| `src/pkce.ts`            | verifier·S256 challenge (단위 테스트)                                     |
| `src/config.ts`          | `EXPO_PUBLIC_WEB_ORIGIN`, `EXPO_PUBLIC_API_URL` (기본값은 로컬 개발 서버) |

### 로그인

```
웹뷰 /login "GitHub로 계속하기" → {API}/auth/github?next=… 이동 시도
  → 셸이 가로챔(onShouldStartLoadWithRequest → false)
  → openAuthSessionAsync({API}/auth/github?client=mobile&code_challenge=…, kkiri://auth/callback)
  → kkiri://auth/callback?code= → POST /auth/mobile/exchange → {token}
  → 웹뷰 source = POST {API}/auth/web-session?next=… (Authorization: Bearer)
  → API가 kkiri_session 쿠키 설정 + 302 {WEB_ORIGIN}{next}
```

- 토큰은 URL에 싣지 않고 셸에 저장하지 않는다. 세션은 웹뷰 쿠키 저장소(영속)에 있다. 만료·로그아웃은 웹이 처리한다.
- 콜백이 `?error=`면 `/login?error=`로, 사용자가 창을 닫으면 현재 페이지에 머문다.

### 이동 규칙

- `WEB_ORIGIN`과 API 출처: 웹뷰 안. 단 API의 `/auth/github`(`client=mobile` 제외)는 네이티브 로그인.
- 그 밖의 `http(s)`: `WebBrowser.openBrowserAsync`, 다른 스킴(`mailto:` 등): `Linking.openURL`.

### 로컬 개발

- `pnpm --filter @kkiri/mobile ios`(개발 빌드, Xcode 필요) 또는 `start`. 웹 :3000·API :4000을 먼저 띄운다.
- iOS 시뮬레이터는 `localhost`가 그대로 된다. Android 에뮬레이터는 `adb reverse tcp:3000 tcp:3000 && adb reverse tcp:4000 tcp:4000`로 `localhost`를 유지해야 쿠키 도메인이 맞는다.
- `DEV_LOGIN=true`면 웹 `/login`의 개발 로그인으로 GitHub 없이 확인할 수 있다.
- pnpm 기본 링커(심볼릭 링크)로 Metro 번들이 된다(`expo export` 확인). `node-linker=hoisted`는 필요 없다.

## 네이티브 설계 (2차 이후 참고)

## 범위

앱은 "참여자가 세션에 들어와 체크인하고 목표를 공유하는" 흐름에 집중한다. 스터디 개설·관리(운영자 기능)와 탐색은 웹으로 보낸다(앱에서는 웹 링크로 연다).

| 화면       | 경로 (Expo Router)            | 비고                                         |
| ---------- | ----------------------------- | -------------------------------------------- |
| 로그인     | `app/(auth)/login.tsx`        | GitHub 로그인 버튼                           |
| OAuth 콜백 | `app/auth/callback.tsx`       | `kkiri://auth/callback?code=` 처리           |
| 대시보드   | `app/(tabs)/index.tsx`        | 다가오는 세션, 오늘 체크인, 스트릭           |
| 내 스터디  | `app/(tabs)/studies.tsx`      | 참여 중 스터디, 일정                         |
| 프로필     | `app/(tabs)/profile.tsx`      | 잔디, 설정 진입                              |
| 세션 룸    | `app/sessions/[id]/index.tsx` | 목표 보드, presence, 타이머, 체크인, QR 스캔 |
| 회고       | `app/sessions/[id]/retro.tsx` | AI 초안(스트리밍), 저장                      |
| 설정       | `app/settings/index.tsx`      | 알림, 로그아웃, 탈퇴                         |
| AI 키      | `app/settings/ai.tsx`         | provider·모델 선택, 키 등록·삭제             |

`src/`는 웹과 같은 FSD 슬라이스 이름을 쓴다(02-monorepo 대응표).

## 앱 시작과 인증 게이트

```tsx
// apps/mobile/app/_layout.tsx (개요)
export default function RootLayout() {
  const { status } = useAuthBootstrap(); // reads SecureStore, validates via GET /me
  useNotificationRouting(); // push tap → router.push (below)
  useAppStateSocket(); // background/foreground handling (below)

  if (status === 'loading') return <SplashGate />;
  return (
    <Providers>
      <Stack>
        <Stack.Protected guard={status === 'signedIn'}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="sessions/[id]" />
          <Stack.Screen name="settings" />
        </Stack.Protected>
        <Stack.Protected guard={status !== 'signedIn'}>
          <Stack.Screen name="(auth)/login" />
        </Stack.Protected>
        <Stack.Screen name="auth/callback" />
      </Stack>
    </Providers>
  );
}
```

- 스플래시는 `expo-splash-screen`으로 토큰 확인이 끝날 때까지 유지한다(로그인 화면이 깜빡이지 않게).
- `/me`가 401이면 토큰 삭제 후 로그인 화면. 네트워크 오류면 토큰을 유지하고 캐시된 데이터로 시작(오프라인 시작 허용).

### 토큰 저장

```ts
// apps/mobile/src/shared/lib/secure-token.ts
import * as SecureStore from 'expo-secure-store';

const KEY = 'kkiri_token';

/** Session token lives only in Keychain/Keystore, never in AsyncStorage. */
export const secureToken = {
  get: () => SecureStore.getItemAsync(KEY),
  set: (token: string) =>
    SecureStore.setItemAsync(KEY, token, { keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK }),
  clear: () => SecureStore.deleteItemAsync(KEY),
};
```

`AFTER_FIRST_UNLOCK`: 백그라운드에서 알림 처리 중에도 읽을 수 있도록.

## 푸시 알림

### 권한 요청 시점

iOS는 한 번 거절하면 다시 시스템 팝업을 띄울 수 없다. 그래서 앱 첫 실행이 아니라 **이유가 분명한 순간**에 사전 안내 화면을 먼저 보여주고 시스템 권한을 요청한다.

1. 처음으로 스터디 신청이 승인된 직후("세션 30분 전에 알려드릴까요?")
2. 대시보드에 다가오는 세션이 있는데 권한이 `undetermined`일 때 배너

거절된 상태(`denied`)면 설정 화면에서 "시스템 설정 열기"(`Linking.openSettings()`)만 제공한다.

### 토큰 등록

```ts
const { data: token } = await Notifications.getExpoPushTokenAsync({
  projectId: Constants.expoConfig?.extra?.eas.projectId,
});
await api.me.putPushToken({ token, platform: Platform.OS as 'ios' | 'android' });
```

- 앱 시작 시마다 다시 등록한다(upsert, `lastSeenAt` 갱신). 토큰이 바뀌어도 자동 반영.
- 로그아웃 시 `DELETE /me/push-tokens/:token` 후 세션 토큰 삭제.
- Android는 알림 채널을 만든다: `session-reminder`(높음), `membership`(기본).

### 알림 종류

| 종류                | 트리거                       | data                                                          |
| ------------------- | ---------------------------- | ------------------------------------------------------------- |
| 세션 30분 전        | BullMQ 지연 잡               | `{url: "kkiri://sessions/{id}"}`                              |
| 체크인 마감 10분 전 | BullMQ 지연 잡(미체크인자만) | `{url: "kkiri://sessions/{id}"}`                              |
| 신청 승인           | 멤버십 상태 변경             | `{url: "kkiri://sessions/{nextSessionId}"}` 또는 대시보드     |
| 신청 도착(운영자)   | 신청 생성                    | `{url: "https://kkiri.dev/app/studies/{id}/manage"}` (웹으로) |

### 탭 처리

```ts
// apps/mobile/src/app/hooks/use-notification-routing.ts (개요)
export function useNotificationRouting() {
  const router = useRouter();
  useEffect(() => {
    const open = (r: Notifications.NotificationResponse | null) => {
      const url = r?.notification.request.content.data?.url;
      if (typeof url !== 'string') return;
      if (url.startsWith('kkiri://')) router.push(url.replace('kkiri://', '/'));
      else WebBrowser.openBrowserAsync(url);
    };
    Notifications.getLastNotificationResponseAsync().then(open); // cold start
    const sub = Notifications.addNotificationResponseReceivedListener(open); // warm
    return () => sub.remove();
  }, [router]);
}
```

포그라운드에서 받은 알림은 `setNotificationHandler`로 배너를 보여주되, 이미 그 세션 룸을 보고 있으면 표시하지 않는다.

## 백그라운드 복귀

```ts
// apps/mobile/src/app/hooks/use-app-state-socket.ts (개요)
export function useAppStateSocket() {
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        focusManager.setFocused(true); // TanStack Query refetches stale queries
        socket.connect(); // "connect" handler re-joins rooms with sinceVersion
      } else if (state === 'background') {
        focusManager.setFocused(false);
        socket.disconnect(); // OS would kill it anyway; be explicit and save battery
      }
    });
    return () => sub.remove();
  }, []);
}
```

- `onlineManager`를 `@react-native-community/netinfo`와 연결해 오프라인이면 쿼리를 멈추고, 복귀 시 재시도한다.
- 백그라운드 전환 시점의 목표 board `version`을 그대로 두므로, 복귀 후 `room:join {sinceVersion}`이 delta만 받는다(06-realtime ③ 시퀀스).
- 진행 중인 mutation은 TanStack Query의 기본 재시도에 맡긴다(멱등 키로 중복 방지).

## 딥링크

| 형태               | 예                                   | 설정                                                             |
| ------------------ | ------------------------------------ | ---------------------------------------------------------------- |
| 커스텀 스킴        | `kkiri://sessions/123`               | `app.config.ts`의 `scheme: "kkiri"`                              |
| iOS Universal Link | `https://kkiri.dev/app/sessions/123` | `ios.associatedDomains: ["applinks:kkiri.dev"]` + 웹의 AASA      |
| Android App Link   | 같음                                 | `android.intentFilters` (`autoVerify: true`) + `assetlinks.json` |

- 웹 경로 `/app/sessions/:id`와 앱 경로 `sessions/[id]`가 다르므로 `app/+native-intent.tsx`의 `redirectSystemPath`에서 `/app/` 접두사를 떼어 매핑한다.
- 웹은 `app/.well-known/apple-app-site-association/route.ts`, `app/.well-known/assetlinks.json/route.ts`에서 `application/json`으로 제공한다. AASA의 `components`는 `/app/sessions/*`만 포함(나머지 웹 링크는 브라우저로).
- 앱 미설치 사용자는 같은 URL이 웹 세션 룸으로 열린다(링크 하나로 양쪽 대응).

## AI 스트리밍

React Native 기본 `fetch`는 응답 스트림(`ReadableStream`)을 지원하지 않는다. Expo SDK의 `expo/fetch`는 지원하므로 api-client에 주입한다.

```ts
import { fetch as expoFetch } from 'expo/fetch';
export const api = createApiClient({
  baseUrl: API_URL,
  getAuthHeader,
  fetch: expoFetch as typeof fetch,
});
```

SSE 파싱은 `@kkiri/api-client`의 `readSse(response)`(웹과 공용)로 한다. `EventSource` 폴리필은 쓰지 않는다(POST 불가, 헤더 제약).

## QR 체크인

- `expo-camera`의 바코드 스캔(`barcodeScannerSettings: { barcodeTypes: ["qr"] }`).
- QR 내용: `kkiri://sessions/{id}/check-in?t={token}`. 기본 카메라 앱으로 찍어도 딥링크로 열린다.
- 카메라 권한도 "체크인 버튼 옆 QR 아이콘 탭" 시점에 요청한다.

## 리스트·이미지 성능

- 목표 보드, 스터디 목록: `@shopify/flash-list`(셀 재활용). `estimatedItemSize` 지정, 아이템 컴포넌트는 `memo`.
- 아바타: `expo-image`(디스크 캐시, `cachePolicy: "memory-disk"`).
- 잔디: `react-native-svg`로 직접 그림.

## 빌드·배포 (EAS)

```jsonc
// apps/mobile/eas.json
{
  "cli": { "appVersionSource": "remote" },
  "build": {
    "development": {
      "developmentClient": true,
      "distribution": "internal",
      "channel": "development",
    },
    "preview": {
      "distribution": "internal",
      "channel": "preview",
      "env": { "API_URL": "https://api.staging.kkiri.dev" },
    },
    "production": {
      "channel": "production",
      "autoIncrement": true,
      "env": { "API_URL": "https://api.kkiri.dev" },
    },
  },
  "submit": { "production": {} },
}
```

```ts
// apps/mobile/app.config.ts (발췌)
export default {
  name: 'kkiri',
  slug: 'kkiri',
  scheme: 'kkiri',
  runtimeVersion: { policy: 'fingerprint' }, // native change → new runtime → OTA won't reach old binaries
  updates: { url: 'https://u.expo.dev/<projectId>' },
  ios: { bundleIdentifier: 'dev.kkiri.app', associatedDomains: ['applinks:kkiri.dev'] },
  android: { package: 'dev.kkiri.app', intentFilters: [/* App Links */] },
  plugins: [
    'expo-router',
    'expo-secure-store',
    'expo-notifications',
    ['expo-camera', { cameraPermission: 'QR 체크인에 카메라를 사용합니다.' }],
  ],
};
```

| 변경 종류                   | 배포 방법                                          |
| --------------------------- | -------------------------------------------------- |
| JS·에셋만                   | `eas update --channel production` (심사 없음)      |
| 네이티브 모듈 추가·SDK 변경 | `eas build` → TestFlight / Play 내부 테스트 → 심사 |
| 긴급 롤백                   | `eas update:rollback` 또는 이전 업데이트 재게시    |

- `fingerprint` 정책: 네이티브 의존성이 바뀌면 runtimeVersion이 달라져, 호환 안 되는 OTA가 구버전 바이너리에 내려가지 않는다.
- OTA 후 API 호환: API는 `/v1` 안에서 필드 추가만 하고 제거·의미 변경은 하지 않는다(05-api).
- 9주차: `preview` 빌드를 TestFlight 외부 테스트와 Play 내부 테스트 트랙에 배포.

## 스토어 심사 대비

- 개인정보 처리방침 URL(`https://kkiri.dev/privacy`), 계정 삭제 기능(앱 안에서 탈퇴 가능해야 함, iOS 요구사항).
- 심사용 데모 계정: GitHub OAuth만 있어 심사자가 로그인하기 어렵다. 심사 빌드에 한해 `/auth/review-login`(고정 계정, 별도 시크릿, 운영 API에서 특정 계정만)을 열고 심사 메모에 안내한다. 심사 후 비활성화.
- 사용자 개인 AI 키 입력 화면: 키는 서버에 암호화 저장되고 사용자가 언제든 삭제할 수 있다는 문구를 표시.

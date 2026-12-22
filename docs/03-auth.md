# 03. 인증

결정 배경은 [ADR-0001](adr/0001-auth-server-session.md). 요약: 로그인 상태는 Redis에 저장한 서버 세션 하나로 관리하고, 웹은 그 세션 ID를 httpOnly 쿠키로, 앱은 같은 값을 `Authorization: Bearer`로 보낸다.

## 도메인과 쿠키

| 구분 | 도메인          |
| ---- | --------------- |
| 웹   | `kkiri.dev`     |
| API  | `api.kkiri.dev` |

```
Set-Cookie: kkiri_session=<token>; Domain=.kkiri.dev; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=2592000
```

- API가 쿠키를 상위 도메인(`.kkiri.dev`)으로 발급하므로 웹(`kkiri.dev`)의 `proxy.ts`가 같은 쿠키의 존재를 확인할 수 있다. **웹과 API가 같은 상위 도메인을 쓰는 것이 이 설계의 전제**다.
- `SameSite=Lax`: 다른 사이트에서 오는 POST에는 쿠키가 실리지 않아 CSRF 1차 방어가 된다. GitHub에서 돌아오는 top-level GET 리다이렉트에는 실린다.
- Vercel 프리뷰(`*.vercel.app`)는 상위 도메인이 달라 쿠키를 공유할 수 없다. 프리뷰는 staging API의 `/auth/preview-login`(staging 전용, 고정 테스트 계정, `PREVIEW_LOGIN_SECRET` 필요)으로 프리뷰 도메인 쿠키를 받는다. 운영 빌드에서는 해당 라우트를 등록하지 않는다.

## 세션 저장 (Redis)

| 키                          | 값                                                                                | TTL                                         |
| --------------------------- | --------------------------------------------------------------------------------- | ------------------------------------------- |
| `auth:sess:{sha256(token)}` | `{userId, platform: "web"\|"ios"\|"android"\|"admin", createdAt, lastSeenAt, ua}` | 30일, 슬라이딩 (`admin`은 8시간, 연장 없음) |
| `auth:user:{userId}`        | set of `sha256(token)`                                                            | 없음(정리 잡)                               |
| `auth:state:{state}`        | `{next, client: "web"\|"mobile"\|"admin", codeVerifier}`                          | 10분                                        |
| `auth:mcode:{code}`         | 앱에 넘길 세션 토큰 원문 + `codeChallenge` (교환 즉시 삭제)                       | 60초, GETDEL                                |

- 토큰: `crypto.randomBytes(32).toString("base64url")`(256bit).
- Redis에는 토큰의 SHA-256 해시를 키로 저장한다. Redis 덤프가 유출돼도 세션을 탈취할 수 없다.
- 슬라이딩 갱신은 매 요청이 아니라 `lastSeenAt`이 1시간 이상 지났을 때만 `EXPIRE`를 다시 건다(쓰기 횟수 감소).
- 로그아웃: 해당 세션 키 삭제. 전체 로그아웃(설정 화면): `auth:user:{userId}`의 모든 키 삭제.
- 탈퇴: 전체 로그아웃 + 사용자 데이터 삭제(12-infra-ops 개인정보 항목).

## 웹 로그인 흐름

1. `proxy.ts`가 `/app/**` 비로그인 요청을 `/login?next=<원래 경로>`로 보낸다.
2. `/login` 페이지의 "GitHub로 계속" 버튼은 `https://api.kkiri.dev/auth/github?next=<next>`로 이동한다.
3. API는 `next`를 **검증**한 뒤 `state`(랜덤 32바이트)를 만들고 Redis에 `{next, client:"web"}`로 저장, GitHub authorize URL로 302.
4. GitHub 콜백 `GET /auth/github/callback?code&state`:
   - `auth:state:{state}`를 `GETDEL`(재사용 방지). 없으면 400.
   - code → access token 교환, `GET /user`로 프로필 조회. GitHub access token은 저장하지 않는다(v2의 커밋 연동 때 별도 동의로 다시 받는다).
   - `User` upsert(`githubId` 기준, username·avatar 갱신).
   - 세션 생성, 쿠키 발급, `WEB_ORIGIN + next`로 302.

### `next` 검증 (오픈 리다이렉트 방지)

```ts
// packages/domain/src/auth/safe-next.ts
/**
 * Returns a same-origin relative path, or "/app" when the input is unsafe.
 * Rejects absolute URLs, protocol-relative ("//evil.com") and backslash tricks ("/\evil.com").
 */
export function safeNextPath(next: string | null | undefined): string {
  if (!next || !next.startsWith('/')) return '/app';
  if (next.startsWith('//') || next.startsWith('/\\')) return '/app';
  if (/[\u0000-\u001f]/.test(next)) return '/app';
  return next;
}
```

웹(`/login` 페이지)과 API(콜백) 양쪽에서 같은 함수를 쓴다. 단위 테스트에 `//evil.com`, `/\evil.com`, `https://evil.com`, `%2F%2Fevil.com`(디코딩 후 재검사), 제어 문자 케이스를 넣는다.

## 앱 로그인 흐름

```mermaid
sequenceDiagram
  participant M as 앱
  participant B as 시스템 브라우저 (ASWebAuthenticationSession / Custom Tabs)
  participant A as API
  participant G as GitHub
  M->>B: WebBrowser.openAuthSessionAsync(api/auth/github?client=mobile, "kkiri://auth/callback")
  B->>A: GET /auth/github?client=mobile
  A-->>B: 302 GitHub
  B->>G: 로그인
  G-->>B: 302 api/auth/github/callback
  B->>A: callback
  A->>A: User upsert, 세션 생성, 1회용 code 저장(60초)
  A-->>B: 302 kkiri://auth/callback?code=xyz
  B-->>M: 리다이렉트 URL 반환
  M->>A: POST /auth/mobile/exchange {code}
  A->>A: GETDEL auth:mcode:{code}
  A-->>M: {token, user}
  M->>M: SecureStore.setItemAsync("kkiri_token", token)
```

- 세션 토큰을 리다이렉트 URL에 직접 싣지 않는다. 커스텀 스킴은 다른 앱이 가로챌 수 있어서, URL에는 60초짜리 1회용 code만 싣고 토큰은 HTTPS 응답 본문으로 받는다.
- 추가로 PKCE를 쓴다: 앱이 `code_verifier`를 만들고 `code_challenge`를 `/auth/github`에 넘긴다. 교환 시 `code_verifier`를 함께 보내 같은 앱이 시작한 흐름인지 확인한다(`auth:state`에 challenge 저장).
- 토큰 저장: `expo-secure-store`(iOS Keychain, Android Keystore). AsyncStorage 사용 금지.
- 401 응답을 받으면 토큰 삭제 후 로그인 화면으로.

### 웹뷰 셸로 세션 넘기기 (ADR-0006)

1차 앱(웹뷰 셸)은 위 흐름으로 받은 토큰을 저장하지 않고 웹뷰 쿠키로 옮긴다.

- 셸이 웹뷰에 `POST /auth/web-session`을 `?next=`, `Authorization: Bearer <token>`으로 로드한다(`next`는 비밀이 아니라 쿼리로 받는다).
- API는 Bearer로 온 **앱(`ios`/`android`) 세션**만 받는다(쿠키·웹·관리자 세션은 403). 같은 토큰으로 `kkiri_session` 쿠키를 설정하고 `302 {WEB_ORIGIN}{safeNextPath(next)}`.
- 브라우저는 교차 사이트 요청에 Authorization 헤더를 붙일 수 없어 CSRF 대상이 아니다. 토큰은 URL에 나타나지 않는다.

## 관리자 콘솔 로그인 (`apps/admin`)

관리자 콘솔은 사용자용 웹과 분리된 앱이다(ADR-0005). 웹 쪽 공격면을 넓히지 않도록 쿠키를 공유하지 않고, API의 CORS·CSRF 허용 출처(`WEB_ORIGIN`)도 늘리지 않는다.

- **관리자 지정**: `User.role = admin`. 부여·회수는 `pnpm --filter @kkiri/api admin:grant <username> [--revoke]`(빌드 후)로만 한다. 해당 사용자는 먼저 한 번 로그인해 있어야 한다.
- **로그인**: 앱 흐름과 같은 1회용 code + PKCE를 쓴다.
  1. 콘솔 서버의 `/auth/start`가 verifier를 만들어 httpOnly 쿠키(`/auth` 경로, 10분)에 넣는다.
  2. 브라우저를 `/auth/github?client=admin&code_challenge=`로 보낸다(`ADMIN_ORIGIN`이 없으면 404).
  3. 콜백에서 API가 role을 확인한다. 관리자가 아니면 세션을 만들지 않고 `${ADMIN_ORIGIN}/auth/callback?error=FORBIDDEN`으로 보낸다.
  4. 관리자면 `platform: admin` 세션을 만들고 `?code=`로 보낸다.
  5. 콘솔 서버가 `POST /auth/mobile/exchange`로 토큰을 받아 `kkiri_admin_session` 쿠키(httpOnly, Secure, SameSite=Lax, 8시간)에 둔다.
- **API 호출**: 콘솔의 브라우저는 API를 직접 부르지 않는다. 서버 컴포넌트와 Server Action이 Bearer로 부른다. 그래서 콘솔 출처를 CORS에 추가할 필요가 없다.
- **`/admin/**` 인가**(`AdminGuard`): 세션 platform이 `admin`이어야 하고, 매 요청 DB에서 role이 `admin`이며 정지 상태가 아닌지 다시 확인한다. 관리자의 일반 웹·앱 세션으로는 `/admin`을 부를 수 없고, role 회수는 다음 요청부터 바로 적용된다.
- **SameSite=Lax 이유**: 세션 쿠키가 GitHub → API → 콘솔로 이어지는 교차 사이트 리다이렉트 끝에서 설정된다. Strict면 직후 이동에서 쿠키가 빠진다. 콘솔에는 브라우저용 API가 없고, Server Action은 Next가 Origin을 검사한다.
- 로컬 개발: `ADMIN_DEV_LOGIN=true`(콘솔)와 `DEV_LOGIN=true`(API)일 때 `POST /auth/dev-login {username, client: "admin"}`로 관리자 세션을 받는다. 관리자가 아니면 403이다. 관리자 세션은 웹 쿠키로 내려가지 않는다.

## 계정 정지

- `User.suspendedAt`이 있으면 로그인(GitHub·dev-login 모두)에서 세션을 만들지 않는다. 웹은 `/login?error=ACCOUNT_SUSPENDED`, 앱은 `kkiri://auth/callback?error=ACCOUNT_SUSPENDED`, 콘솔은 `/auth/callback?error=ACCOUNT_SUSPENDED`로 돌려보낸다. dev-login은 403 `ACCOUNT_SUSPENDED`로 응답한다.
- 정지하는 순간 `auth:user:{userId}`의 모든 세션을 지워 즉시 로그아웃시킨다.
- 관리자 계정은 정지할 수 없다(먼저 role을 회수한다).

## API 측 인증 처리

```ts
// apps/api/src/auth/auth.guard.ts (개요)
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(private readonly sessions: SessionStore) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const req = ctx.switchToHttp().getRequest<Request>();
    const token = readBearer(req) ?? req.cookies[SESSION_COOKIE];
    if (!token) throw new UnauthorizedException();
    const session = await this.sessions.touch(token); // validates + sliding refresh
    if (!session) throw new UnauthorizedException();
    req.user = { id: session.userId, via: readBearer(req) ? 'bearer' : 'cookie' };
    return true;
  }
}
```

- 전역 가드로 등록하고 공개 엔드포인트는 `@Public()` 데코레이터로 예외 처리한다(기본이 "막힘"이어야 실수로 열리지 않는다).
- **CSRF**: `via === "cookie"`이고 메서드가 `POST/PUT/PATCH/DELETE`면 `Origin` 헤더가 `WEB_ORIGIN` 허용목록에 있어야 한다. Bearer 요청은 브라우저가 자동으로 붙이지 않으므로 검사하지 않는다.
- CORS: `origin: [WEB_ORIGIN]`, `credentials: true`. 앱은 CORS 대상이 아니다.
- 인증 엔드포인트 rate limit: IP당 20회/분.

## 소켓 인증

```ts
// apps/api/src/realtime/socket-auth.middleware.ts (개요)
io.use(async (socket, next) => {
  const token =
    socket.handshake.auth?.token ?? parseCookie(socket.handshake.headers.cookie)[SESSION_COOKIE];
  const session = token ? await sessions.get(token) : null;
  if (!session) return next(new Error('UNAUTHORIZED'));
  socket.data.userId = session.userId;
  next();
});
```

- 웹은 `withCredentials: true`로 쿠키를 보내고, 앱은 `auth: { token }`으로 보낸다.
- 연결 시점에만 인증하므로, 로그아웃 시 해당 사용자의 소켓을 `io.in("user:{userId}").disconnectSockets()`로 끊는다(연결 시 `user:{userId}` 룸에도 join).
- 세션 룸 join 시 멤버십(approved)을 별도로 확인한다(06-realtime).

## Next.js 서버에서 API 호출

`/app/**` 레이아웃·페이지가 서버에서 초기 데이터를 가져올 때 쿠키를 전달한다.

```ts
// apps/web/src/shared/api/server.ts
import { cookies } from 'next/headers';
import { createApiClient } from '@kkiri/api-client';

/** API client for Server Components; forwards the session cookie. */
export async function serverApi() {
  const jar = await cookies();
  const session = jar.get('kkiri_session')?.value;
  return createApiClient({
    baseUrl: process.env.API_URL!,
    getAuthHeader: async () => (session ? `Bearer ${session}` : undefined),
  });
}
```

서버 간 호출은 쿠키 대신 Bearer로 보낸다(Origin 검사 대상이 아니고, 서버에서 쿠키 헤더를 조립할 필요가 없다).

## 테스트 체크리스트 (커버리지 100% 대상)

- state 재사용·만료 시 400
- `next` 오픈 리다이렉트 케이스 전부
- 모바일 code 재사용·만료·verifier 불일치
- 쿠키 요청 + 잘못된 Origin → 403, Bearer 요청은 Origin 무관
- 만료 세션 → 401, 슬라이딩 갱신 동작
- 로그아웃 후 기존 소켓 끊김

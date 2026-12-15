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

| 키                          | 값                                                                       | TTL            |
| --------------------------- | ------------------------------------------------------------------------ | -------------- |
| `auth:sess:{sha256(token)}` | `{userId, platform: "web"\|"ios"\|"android", createdAt, lastSeenAt, ua}` | 30일, 슬라이딩 |
| `auth:user:{userId}`        | set of `sha256(token)`                                                   | 없음(정리 잡)  |
| `auth:state:{state}`        | `{next, client: "web"\|"mobile", codeVerifier}`                          | 10분           |
| `auth:mcode:{code}`         | 앱에 넘길 세션 토큰 원문 + `codeChallenge` (교환 즉시 삭제)              | 60초, GETDEL   |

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

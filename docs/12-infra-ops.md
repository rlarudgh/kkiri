# 12. 인프라와 운영

## 환경

| 환경       | 웹                          | API·워커                    | DB·Redis                 | 용도                      |
| ---------- | --------------------------- | --------------------------- | ------------------------ | ------------------------- |
| local      | `next dev` (localhost:3000) | `nest start --watch` (4000) | docker compose           | 개발                      |
| preview    | Vercel 프리뷰 (PR마다)      | staging API 공용            | staging                  | PR 확인                   |
| staging    | `staging.kkiri.dev`         | `api.staging.kkiri.dev`     | 별도 인스턴스(최소 플랜) | E2E, 앱 preview 빌드 대상 |
| production | `kkiri.dev`                 | `api.kkiri.dev`             | 관리형 Postgres·Redis    | 운영                      |

로컬 개발에서 쿠키 도메인: 웹 `localhost:3000`, API `localhost:4000`은 같은 호스트(`localhost`)라 쿠키가 공유된다(쿠키는 포트를 구분하지 않음). `COOKIE_DOMAIN`을 비워 두면 host-only 쿠키로 발급한다.

```yaml
# docker-compose.yml
services:
  postgres:
    image: postgres:17
    environment: { POSTGRES_USER: kkiri, POSTGRES_PASSWORD: kkiri, POSTGRES_DB: kkiri }
    ports: ['5432:5432']
    volumes: [pg:/var/lib/postgresql/data]
  redis:
    image: redis:7
    command: ['redis-server', '--maxmemory-policy', 'noeviction']
    ports: ['6379:6379']
volumes: { pg: {} }
```

## 호스팅

웹은 Vercel. API·워커·DB·Redis 호스팅은 [ADR-0004](adr/0004-api-hosting.md)에서 7주차 전까지 결정한다. 결정 전에도 개발이 막히지 않도록 API는 **Docker 이미지 하나 + 환경변수**로만 배포 가능하게 만든다(특정 플랫폼 기능에 의존하지 않음).

결정 기준:

| 기준                      | 이유                                     |
| ------------------------- | ---------------------------------------- |
| WebSocket 장기 연결 지원  | 요청 시간 제한이 있는 서버리스는 불가    |
| 서울·도쿄 리전            | 실시간 반영 지연 p95 200ms 목표          |
| 프로세스 2종(api, worker) | 같은 이미지, 다른 명령                   |
| 관리형 Postgres·Redis     | 백업, `noeviction` 설정 가능 여부        |
| 배포 전 마이그레이션 훅   | release 단계에서 `prisma migrate deploy` |
| 월 비용                   | 운영 기준(무료·저가) 안에서              |

## API 이미지

```dockerfile
# apps/api/Dockerfile (멀티스테이지 개요)
FROM node:22-slim AS deps
RUN corepack enable
WORKDIR /repo
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json ./
COPY apps/api/package.json apps/api/
COPY packages/ packages/
RUN pnpm install --frozen-lockfile --filter @kkiri/api...

FROM deps AS build
COPY apps/api apps/api
RUN pnpm --filter @kkiri/api exec prisma generate && pnpm --filter @kkiri/api build

FROM node:22-slim AS runtime
ENV NODE_ENV=production
WORKDIR /app
COPY --from=build /repo/apps/api/dist ./dist
COPY --from=build /repo/apps/api/prisma ./prisma
COPY --from=build /repo/node_modules ./node_modules
USER node
# api: node dist/main.js  |  worker: node dist/worker.js
CMD ["node", "dist/main.js"]
```

- 실제 구현에서는 `pnpm deploy --prod`로 API 전용 node_modules만 추출해 이미지 크기를 줄인다.
- `SIGTERM` 처리: API는 새 연결 거부 → 소켓에 재연결 유도(클라이언트가 다른 인스턴스로) → 30초 내 종료. 워커는 09-jobs 참조.

## 배포 순서

1. 이미지 빌드·푸시(태그 = git sha).
2. **마이그레이션**: `prisma migrate deploy`를 일회성 작업으로 실행. 실패하면 배포 중단.
3. API·워커 롤링 배포. 헬스체크 `/health/ready`.
4. Sentry release 생성(`sentry-cli releases new <sha>`), 소스맵 업로드.
5. 웹은 Vercel이 `main` push로 자동 배포.

### 마이그레이션 원칙 (expand → migrate → contract)

배포 중에는 구버전·신버전 API가 동시에 돌고, 앱은 구버전이 오래 남는다. 그래서 파괴적 변경은 세 번에 나눠 배포한다.

| 단계     | 예: `Study.region` → `Study.location` 이름 변경 |
| -------- | ----------------------------------------------- |
| expand   | `location` 컬럼 추가, 코드는 둘 다 쓰기         |
| migrate  | 백필 스크립트, 코드는 `location` 읽기           |
| contract | 다음 배포에서 `region` 제거                     |

PR 템플릿에 "이 마이그레이션은 이전 버전 코드와 호환되는가" 체크 항목을 둔다.

## 환경변수

`@kkiri/config`의 `parseEnv(zodSchema)`로 앱 시작 시 검증한다. 누락·형식 오류면 시작하지 않는다.

| 변수                       | 사용처           | 설명                                                           |
| -------------------------- | ---------------- | -------------------------------------------------------------- |
| `DATABASE_URL`             | api, worker      | Postgres                                                       |
| `REDIS_URL`                | api, worker      | 세션·adapter·presence·rate limit                               |
| `QUEUE_REDIS_URL`          | api, worker      | 선택. 없으면 `REDIS_URL` (noeviction 분리 필요 시)             |
| `WEB_ORIGIN`               | api, worker      | `https://kkiri.dev` (CORS, Origin 검사, 리다이렉트, 재검증)    |
| `COOKIE_DOMAIN`            | api              | `.kkiri.dev` (로컬은 비움)                                     |
| `GITHUB_CLIENT_ID`         | api              |                                                                |
| `GITHUB_CLIENT_SECRET`     | api              |                                                                |
| `QR_SECRET`                | api              | QR 토큰 HMAC 키                                                |
| `REVALIDATE_SECRET`        | api(worker), web | 재검증 호출 공유 시크릿                                        |
| `AI_KEY_ENCRYPTION_KEYS`   | api              | `"<ver>:<base64 32B>,..."` 사용자 AI 키 마스터 키(10-ai-retro) |
| `AI_KEY_ENCRYPTION_ACTIVE` | api              | 새 암호화에 쓸 마스터 키 버전                                  |
| `EXPO_ACCESS_TOKEN`        | worker           | Expo Push 보안 발송                                            |
| `SENTRY_DSN`               | 전부             | 앱별 DSN                                                       |
| `API_URL`                  | web, mobile      | 서버 컴포넌트·앱의 API 주소                                    |
| `NEXT_PUBLIC_API_URL`      | web              | 브라우저용 API 주소                                            |
| `NEXT_PUBLIC_POSTHOG_KEY`  | web, mobile      |                                                                |
| `PREVIEW_LOGIN_SECRET`     | api(staging)     | 프리뷰 로그인(03-auth). 운영에는 설정 금지                     |

서버에 LLM API 키는 없다. AI 호출은 사용자가 등록한 키로만 한다(ADR-0003).

시크릿은 호스팅 플랫폼·Vercel·EAS의 시크릿 저장소에만 두고, 레포에는 `.env.example`(값 없이 이름과 설명)만 커밋한다.

## 관측성

| 영역      | 도구                      | 내용                                                           |
| --------- | ------------------------- | -------------------------------------------------------------- |
| 에러      | Sentry (web, mobile, api) | release = git sha(앱은 EAS update id 태그 추가), 소스맵 업로드 |
| 로그      | pino (JSON) → 플랫폼 로그 | `requestId`, `userId`, 지연 시간. 민감 필드 redact             |
| 지표      | 로그 기반 + Redis 집계    | 소켓 연결 수, 반영 지연 p95, 큐 대기·실패 수, AI fallback 비율 |
| 제품 분석 | PostHog                   | 퍼널 이벤트(아래)                                              |
| 가용성    | 외부 업타임 모니터(무료)  | `/health/ready`, `kkiri.dev` 5분 간격                          |

### 퍼널 이벤트

| 이벤트                  | 속성                             |
| ----------------------- | -------------------------------- |
| `study_detail_viewed`   | `slug`, `source`(검색·직접·초대) |
| `apply_clicked`         | `slug`, `loggedIn`               |
| `signup_completed`      | `platform`                       |
| `application_submitted` | `studyId`                        |
| `application_approved`  | `studyId`, `waitHours`           |
| `first_check_in`        | `studyId`, `daysSinceSignup`     |
| `goal_created`          | `sessionId`                      |
| `retro_saved`           | `draftKind`(ai·template·none)    |
| `ai_key_registered`     | `provider`                       |

이벤트 속성에 목표·회고 본문 같은 사용자 작성 내용은 넣지 않는다.

## 보안 체크리스트

- [ ] 모든 API는 기본 인증 필요, 공개는 `@Public()`으로 명시(03-auth)
- [ ] 쿠키 요청의 변경 메서드는 Origin 검사(CSRF)
- [ ] 로그인 후 `next` 오픈 리다이렉트 방지(`safeNextPath`)
- [ ] OAuth `state` 1회용, 앱은 1회용 code + PKCE
- [ ] 세션 토큰은 Redis에 해시로 저장
- [ ] CORS 허용목록 = `WEB_ORIGIN`만, `credentials: true`
- [ ] `helmet` 기본 헤더, 웹은 CSP(`connect-src`에 API·소켓 도메인만)
- [ ] 입력 길이 제한(Zod `max`), 요청 본문 크기 제한 100KB
- [ ] 재검증 엔드포인트 시크릿 상수 시간 비교, 태그 형식 허용목록
- [ ] 사용자 AI 키: 봉투 암호화, AAD 바인딩, 로그·Sentry 스크럽, 마스터 키 회전 절차 문서화(10-ai-retro)
- [ ] QR 토큰 HMAC, 30초 회전
- [ ] rate limit(인증·일반·AI)
- [ ] 테스트용 로그인 라우트는 `NODE_ENV`/환경별로만 등록, 운영 빌드에서 제외 확인
- [ ] `pnpm audit` CI 실행(high 이상 실패)

## 개인정보와 탈퇴

- 수집: GitHub 기본 프로필(id, login, 이름, 아바타). 이메일은 받지 않는다(OAuth scope 없음: `read:user`만).
- 탈퇴(`DELETE /me`): 세션 전체 삭제 → `User` 삭제(cascade로 멤버십·체크인·목표·회고·잔디·스트릭·푸시 토큰·AI 키·AI 사용 기록 삭제). 본인이 owner인 스터디는 다른 멤버에게 owner 이전을 먼저 요구하고, 멤버가 없으면 `archived` 처리.
- 스터디 출석률 통계에서 탈퇴자는 빠진다(익명화 대신 삭제를 선택: 단순하고 요구사항에 부합).
- 백업에 남은 데이터는 백업 보존 기간(7일) 후 소멸한다고 처리방침에 명시.

## 비용 관리

| 항목     | 방법                                                   |
| -------- | ------------------------------------------------------ |
| LLM      | 서비스 부담 없음(BYOK)                                 |
| 소켓     | 인스턴스 1대로 시작, 부하 테스트로 한계 확인 후 확장   |
| Redis    | 최소 플랜, presence·타이머 키에 TTL, 잡 기록 자동 삭제 |
| Postgres | 최소 플랜, tombstone·만료 데이터 정리 잡               |
| Vercel   | Hobby/Pro 한도 내, 이미지 최적화는 아바타에만          |
| EAS      | 무료 빌드 한도 내, JS 변경은 OTA                       |

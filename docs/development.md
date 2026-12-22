# 개발자 가이드

처음 저장소를 받은 사람이 로컬에서 실행하고, 기능을 하나 추가해 PR을 올리기까지의 절차다. 설계(왜 이렇게 만들었나)는 [docs/README.md](README.md), 진행 상황과 할 일은 [project-status.md](project-status.md).

## 1. 준비물

| 도구     | 버전                   | 비고                                                       |
| -------- | ---------------------- | ---------------------------------------------------------- |
| Node     | 22.12+ (`.nvmrc` = 22) | `nvm use`                                                  |
| pnpm     | 10 (`packageManager`)  | `corepack enable`                                          |
| Postgres | 14+ (CI는 17)          | `docker compose up -d` 또는 Homebrew                       |
| Redis    | 7                      | 같은 compose에 포함. `maxmemory-policy noeviction`(BullMQ) |
| Xcode    | 앱(`apps/mobile`)만    | iOS 시뮬레이터. Android는 Android Studio + `adb`           |

## 2. 처음 세팅

```bash
pnpm install                                    # husky 훅도 설치됨

# 환경변수 (.env는 커밋하지 않는다)
cp apps/api/.env.example apps/api/.env
cp apps/web/.env.example apps/web/.env.local
cp apps/admin/.env.example apps/admin/.env.local   # 관리자 콘솔을 쓸 때만

# DB·Redis
docker compose up -d                            # postgres(kkiri/kkiri) :5432, redis :6379
createdb -h localhost -U kkiri kkiri_test       # API 통합 테스트용 (Homebrew면 createdb kkiri kkiri_test)
pnpm --filter @kkiri/api db:migrate             # 마이그레이션 + Prisma 클라이언트 생성
```

꼭 맞춰야 하는 값:

| 변수                                                      | 규칙                                                                               |
| --------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| `REVALIDATE_SECRET`                                       | API와 웹이 같은 값                                                                 |
| `COOKIE_DOMAIN`                                           | API와 웹이 같은 값. 로컬은 비워 둔다(host-only 쿠키)                               |
| `DEV_LOGIN` / `NEXT_PUBLIC_DEV_LOGIN` / `ADMIN_DEV_LOGIN` | 로컬에서 `true`면 GitHub 없이 아무 아이디로 로그인. 프로덕션 env 스키마는 거부한다 |
| `TEST_DATABASE_URL`, `TEST_REDIS_URL`                     | 개발 DB와 **다른** DB·Redis 인덱스. 테스트가 매번 테이블을 비운다                  |
| `ADMIN_ORIGIN`                                            | 비우면 관리자 로그인이 꺼진다. 로컬은 `http://localhost:3001`                      |

GitHub 로그인을 쓰려면 GitHub OAuth App을 만들고 콜백을 `http://localhost:4000/v1/auth/github/callback`으로 둔 뒤 `GITHUB_CLIENT_ID/SECRET`을 채운다.

## 3. 실행

```bash
pnpm dev                                   # API :4000 + 웹 :3000 + 관리자 콘솔 :3001
pnpm --filter @kkiri/api dev:worker        # BullMQ 워커: 반복 일정 생성, 웹 캐시 재검증, 정리
pnpm --filter @kkiri/mobile ios            # 웹뷰 앱 셸 (웹·API가 떠 있어야 함)
```

- 워커를 띄우지 않으면 반복 일정이 생기지 않고, 스터디를 고쳐도 공개 페이지 캐시가 갱신되지 않는다.
- 관리자 권한: 한 번 로그인한 사용자에게 `pnpm --filter @kkiri/api build && pnpm --filter @kkiri/api admin:grant <username>`(회수는 `--revoke`).
- 앱: Android 에뮬레이터는 `adb reverse tcp:3000 tcp:3000 && adb reverse tcp:4000 tcp:4000`로 `localhost`를 유지한다(쿠키 도메인). 상세는 [08-mobile](08-mobile.md).

## 4. 저장소 지도

```
apps/api      NestJS 11 — src/modules/{identity,study,session,admin}/{domain,application,infrastructure,presentation}
              src/shared(공용 커널), src/worker(BullMQ), prisma/(스키마·마이그레이션), test/(e2e)
apps/web      Next.js 16 (Cache Components) — app/(라우트 껍데기), src/{app,views,widgets,features,entities,shared}
apps/admin    Next.js 16 관리자 콘솔 — 서버에서만 API 호출
apps/mobile   Expo 웹뷰 셸 — 웹을 띄우고 GitHub 로그인만 네이티브
packages/schema      Zod 계약 (요청·응답·ErrorCode) — 모든 형태의 단일 출처
packages/domain      순수 비즈니스 규칙 (권한, 체크인 가능 시간, 스트릭) — 커버리지 100%
packages/realtime    소켓 이벤트 타입
packages/api-client  fetch 클라이언트, queryKeys, 목표 보드 동기화, React 훅
packages/ui          디자인 토큰·UI 원시 컴포넌트 (웹·콘솔 공용)
packages/config      tsconfig, ESLint 프리셋(fsd, ddd), env 파서
```

의존 방향은 `schema` ← `domain`·`realtime`·`api-client` ← apps. 패키지는 빌드 없이 TS 소스를 그대로 export한다.

데이터 흐름의 기본형: **쓰기는 REST, 전파는 소켓**. API가 커밋한 뒤 `session:{id}` 룸에 버전과 함께 브로드캐스트하고, 클라이언트는 버전 공백이 생기면 `?sinceVersion=`으로 따라잡는다(ADR-0002).

## 5. 기능 추가 절차

계약 → 규칙 → API → 클라이언트 → 화면 순서로 간다. 반복 작업은 Claude Code 스킬로 절차가 정리돼 있다.

| 하려는 일                 | 스킬                  | 핵심 파일                                                                                                            |
| ------------------------- | --------------------- | -------------------------------------------------------------------------------------------------------------------- |
| REST 엔드포인트 추가·변경 | `/add-api-endpoint`   | `packages/schema` → `modules/<ctx>/{domain,application,presentation}` → `packages/api-client` → `test/*.e2e.test.ts` |
| DB 스키마 변경            | `/prisma-migration`   | `apps/api/prisma/schema.prisma`, expand → migrate → contract                                                         |
| 소켓 이벤트 추가          | `/add-realtime-event` | `packages/realtime`, 게이트웨이, `use-session-realtime.ts`                                                           |
| 웹 화면·기능 추가         | `/add-web-slice`      | FSD 계층 판정, `index.ts` public API, `server.ts` 분리                                                               |
| 화면 디자인               | `/ui-design`          | `packages/ui`, `.claude/skills/ui-design/references/design-system.md`                                                |

계약(`packages/schema`, `packages/realtime`)이나 설계를 바꾸기 전에 해당 `docs/` 문서를 읽고, 바꾼 내용은 **같은 PR에서 문서도 고친다**. 결정이 바뀌면 ADR을 추가한다(다음 번호는 [docs/README.md](README.md)의 ADR 표 참고).

### 영역별 규칙

세부 규칙은 `.claude/rules/`에 있다. 사람이 읽어도 그대로 코딩 규칙이다.

| 규칙               | 대상                                       |
| ------------------ | ------------------------------------------ |
| `typescript.md`    | 모든 TS: 타입 출처, 경계 검증, 금지 패턴   |
| `backend-ddd.md`   | API 컨텍스트·4계층·의존 규칙 (린트 강제)   |
| `backend-data.md`  | 트랜잭션(UnitOfWork), raw SQL, 시간, Redis |
| `frontend-fsd.md`  | 웹·콘솔 FSD 계층, 서버/클라이언트 컴포넌트 |
| `frontend-next.md` | Next 16 캐시·라우팅·인증                   |
| `web-design.md`    | 토큰, 타입 스케일, 토스트·상태·접근성      |
| `packages.md`      | 공용 계약 변경 순서                        |
| `testing.md`       | 테스트 종류·위치·작성 규칙                 |

자주 걸리는 것만 추리면:

- `any`, `console.*`, 이슈 없는 `// TODO`, `export default`(Next 라우트·설정 제외)는 린트 오류다.
- env는 한 곳에서만 읽는다(API `parseEnv`, 웹 `src/shared/config/env.ts`).
- API 서비스 순서: 인가 → 엔티티 로드 → 도메인 메서드 → `uow.run(저장)` → **커밋 후** 소켓·캐시 부수효과.
- "지금"은 `Clock`으로 읽는다. 테스트는 `FakeClock`.
- 웹 서버 코드의 `new Date()`는 `'use cache'` 함수 안에서만.

## 6. 테스트와 검증

```bash
pnpm lint && pnpm typecheck && pnpm test     # 전체 (turbo)
pnpm format:check                            # CI에서 실패하면 머지 불가 (고치기: pnpm format)
pnpm --filter @kkiri/web build               # Cache Components 오류는 빌드에서만 드러남

pnpm --filter @kkiri/domain test             # 패키지 하나
pnpm --filter @kkiri/api exec vitest run test/sessions.e2e.test.ts -t "check-in"   # 파일·케이스 하나
```

| 위치                                                   | 종류                                                              |
| ------------------------------------------------------ | ----------------------------------------------------------------- |
| `packages/domain`                                      | 순수 함수, 커버리지 100%                                          |
| `packages/schema`                                      | 스키마 경계값                                                     |
| `packages/api-client`                                  | 클라이언트 라우팅, 보드 병합                                      |
| `apps/api/test`                                        | e2e: 실제 Postgres·Redis + Nest 앱, `t.login()`, `sessionFixture` |
| `apps/api/src/**/domain`                               | 애그리거트 단위 테스트                                            |
| `apps/web/test`, `apps/admin/test`, `apps/mobile/test` | 순수 로직(jsdom 또는 node)                                        |

- API e2e는 실제 DB를 쓰고 파일을 순차 실행한다. **같은 테스트 DB로 두 실행을 동시에 돌리지 않는다**(무작위 401/404로 실패한다).
- 외부 시스템(GitHub OAuth, 웹 재검증 호출)만 목으로 바꾼다. DB·Redis는 목으로 바꾸지 않는다.
- 신규 코드 커버리지 80% 이상, 인증·멤버십·체크인 경로는 분기를 빠짐없이.

## 7. 브랜치·커밋·PR

- 브랜치: `main` ← `develop` ← `feature/*`. `release/*`, `hotfix/*`는 `main`과 `develop` 양쪽으로.
- 커밋: Conventional Commits, 접두사 `feat:` `fix:` `docs:` `refactor:` `test:` `chore:`(commitlint가 검사).
- Git 훅(husky):

  | 훅           | 실행                            |
  | ------------ | ------------------------------- |
  | `pre-commit` | lint-staged(바뀐 파일 Prettier) |
  | `commit-msg` | commitlint                      |
  | `pre-push`   | `turbo run lint typecheck`      |

- PR 전 셀프 리뷰: 웹 변경은 `fsd-reviewer`, API는 `ddd-reviewer`, `packages/schema`·`realtime` 변경은 `contract-checker` 에이전트(Claude Code)로 점검한다.
- PR 체크: CI 통과, 충돌 없음, 관련 문서·`project-status.md` 갱신.

### CI (`.github/workflows/ci.yml`)

포맷 검사 → `turbo run lint typecheck test build`(Postgres 17·Redis 7 서비스) → `pnpm audit --prod --audit-level high`. 취약한 하위 의존성은 `pnpm-workspace.yaml`의 `overrides`로 고정한다.

## 8. 문제 해결

| 증상                                                           | 원인 / 해결                                                                                                            |
| -------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| 로컬은 되는데 CI에서만 env가 `undefined`                       | Turbo strict env 모드. 새 환경변수를 `turbo.json`(`globalPassThroughEnv` 또는 태스크 `env`)에 추가                     |
| `next dev`는 되는데 `build`가 프리렌더 오류                    | `params`/`cookies()`를 `<Suspense>` 밖에서 await했거나, 클라이언트 훅(`usePathname`)이 Suspense 밖. `frontend-next.md` |
| `src/generated/prisma`를 못 찾음                               | `pnpm --filter @kkiri/api db:generate` (gitignore 대상)                                                                |
| API e2e가 매번 다른 곳에서 401/403/404                         | 다른 테스트 실행이 같은 테스트 DB를 쓰는 중. 하나만 실행                                                               |
| `sessions.e2e.test.ts`만 `afterAll`에서 "Connection is closed" | 알려진 간헐 실패(테스트 자체는 통과). 다시 실행. [project-status](project-status.md#알려진-이슈)                       |
| 체크인 후 공개 프로필 잔디가 그대로                            | 공개 프로필은 1시간 캐시(알려진 이슈). 대시보드는 즉시 반영                                                            |
| 로그인했는데 쿠키 기반 쓰기가 403                              | `Origin`이 `WEB_ORIGIN`과 다름(CSRF 검사). 포트·호스트 확인                                                            |
| 스터디를 고쳤는데 상세 페이지가 안 바뀜                        | 워커가 안 떠 있음(revalidate 큐) 또는 `REVALIDATE_SECRET` 불일치                                                       |
| 429 Too Many Requests                                          | IP·사용자별 rate limit. 잠시 기다리거나 다른 계정으로                                                                  |
| Android 에뮬레이터에서 로그인 후 쿠키가 안 붙음                | `10.0.2.2` 대신 `adb reverse`로 `localhost` 사용                                                                       |
| `prisma migrate reset`을 하고 싶다                             | 로컬 DB를 지운다. 꼭 필요할 때만, 직접 실행                                                                            |

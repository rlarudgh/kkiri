# kkiri

개발자 모각코 플랫폼. 목표를 올리고 서로의 진행을 실시간으로 보며 함께 코딩합니다.
기획은 [requirement.md](requirement.md), 설계는 [docs/](docs/README.md).
개발을 시작한다면 [개발자 가이드](docs/development.md), 진행 상황은 [진행 현황과 백로그](docs/project-status.md).

## 구성

| 경로                  | 내용                                                                           |
| --------------------- | ------------------------------------------------------------------------------ |
| `apps/api`            | NestJS 11 API + Socket.IO 게이트웨이 + BullMQ 워커 (Prisma 7, Postgres, Redis) |
| `apps/web`            | Next.js 16 (Cache Components, FSD 구조)                                        |
| `apps/admin`          | Next.js 16 관리자 콘솔 (ADR-0005)                                              |
| `apps/mobile`         | Expo 웹뷰 앱 셸, GitHub 로그인만 네이티브 (ADR-0006)                           |
| `packages/ui`         | 디자인 토큰·UI 원시 컴포넌트 (웹·콘솔 공용)                                    |
| `packages/schema`     | Zod 스키마 — API·웹·앱 공용 계약                                               |
| `packages/domain`     | 스트릭·세션 상태·권한 등 순수 함수 (커버리지 100%)                             |
| `packages/realtime`   | 소켓 이벤트 타입                                                               |
| `packages/api-client` | 타입 안전 fetch 클라이언트, query key, 목표 보드 동기화                        |
| `packages/config`     | tsconfig·ESLint(FSD 경계 포함)·env 파서                                        |

## 로컬 실행

필요: Node 22.12+, pnpm 10, Postgres 14+, Redis 7 (`docker compose up -d` 또는 brew).

```bash
pnpm install

# 1) 환경변수
cp apps/api/.env.example apps/api/.env          # DATABASE_URL, REDIS_URL 등 채우기
cp apps/web/.env.example apps/web/.env.local    # REVALIDATE_SECRET은 API와 같은 값

# 2) DB
createdb kkiri && createdb kkiri_test           # docker compose를 쓰면 kkiri는 이미 있음
pnpm --filter @kkiri/api db:migrate

# 3) 실행 — API :4000, 웹 :3000, 관리자 콘솔 :3001
pnpm dev
# 잡(반복 일정 생성, 캐시 재검증, 정리)이 필요하면 다른 터미널에서
pnpm --filter @kkiri/api dev:worker
```

`DEV_LOGIN=true`(API)와 `NEXT_PUBLIC_DEV_LOGIN=true`(웹)이면 `/login`에서 GitHub 없이 아무 아이디로 로그인할 수 있습니다. 프로덕션 env 스키마는 `DEV_LOGIN`을 거부합니다.

GitHub 로그인을 쓰려면 OAuth App을 만들고 콜백을 `http://localhost:4000/v1/auth/github/callback`으로 설정한 뒤 `GITHUB_CLIENT_ID/SECRET`을 채우세요.

## 검증

```bash
pnpm typecheck && pnpm lint && pnpm test   # API 테스트는 TEST_DATABASE_URL / TEST_REDIS_URL의 실제 Postgres·Redis 사용
pnpm --filter @kkiri/web build
```

## 브랜치

`main` ← `develop` ← `feature/*`. 커밋 접두사 `feat:` `fix:` `docs:` `refactor:` `test:` `chore:`.

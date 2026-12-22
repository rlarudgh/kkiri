# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

kkiri는 개발자 모각코 플랫폼이다. 스터디 세션에서 각자 목표를 올리고 서로의 진행을 실시간으로 본다. 기획은 `requirement.md`, 설계(인증·데이터 모델·API·실시간·잡·ADR)는 `docs/` — 계약을 바꾸기 전에 해당 문서를 읽는다.

영역별 상세 규칙은 `.claude/rules/`에 있고 해당 경로 파일을 다룰 때 자동으로 로드된다.

| 규칙               | 대상                                             |
| ------------------ | ------------------------------------------------ |
| `frontend-fsd.md`  | `apps/web`·`apps/admin` FSD 계층·서버/클라이언트 |
| `frontend-next.md` | `apps/web` Next.js 16 캐시·라우팅                |
| `web-design.md`    | `apps/web`·`apps/admin`·`packages/ui` 디자인     |
| `backend-ddd.md`   | `apps/api` 컨텍스트·4계층·의존 규칙              |
| `backend-data.md`  | `apps/api` 트랜잭션·SQL·마이그레이션             |
| `packages.md`      | `packages/*` 공용 계약                           |
| `testing.md`       | 테스트 작성·실행                                 |
| `typescript.md`    | 모든 `.ts`/`.tsx` 타입·검증·에러 규칙            |

## 명령어

pnpm 10 + Turborepo, Node 22(`.nvmrc`). 루트에서 실행.

```bash
pnpm dev                                   # API :4000 (tsup watch) + 웹 :3000 + 관리자 콘솔 :3001
pnpm dev:api | dev:web | dev:admin        # 앱 하나만
pnpm dev:worker                            # BullMQ 워커 (반복 일정·재검증·정리)
pnpm --filter @kkiri/mobile ios            # 웹뷰 앱 셸 개발 빌드 (웹·API를 먼저 띄움, docs/08-mobile.md)
pnpm lint | pnpm typecheck | pnpm test     # 전체 (turbo)
pnpm format:check                          # Prettier — CI에서 실패하면 머지 불가
pnpm --filter @kkiri/web build             # Cache Components 프리렌더 오류는 빌드에서만 드러남

pnpm --filter @kkiri/domain test           # 패키지 하나
pnpm --filter @kkiri/api exec vitest run test/sessions.e2e.test.ts -t "check-in"   # 파일/케이스 하나

pnpm db:migrate                            # prisma migrate dev
pnpm db:generate                           # 클라이언트 생성 → apps/api/src/generated (gitignore)
pnpm db:deploy                             # prisma migrate deploy
pnpm admin:grant <username> [--revoke]     # API 빌드 후 관리자 지정 (먼저 한 번 로그인한 사용자)
```

API 테스트는 실제 Postgres·Redis(`apps/api/.env`의 `TEST_DATABASE_URL`, `TEST_REDIS_URL`)를 쓴다. 먼저 `docker compose up -d` 또는 로컬 서비스를 띄운다.

Turbo는 strict env 모드다. 태스크가 새 환경변수를 읽으면 `turbo.json`(`globalPassThroughEnv` 또는 태스크 `env`)에 추가해야 한다 — 로컬은 `.env` 덕분에 되고 CI에서만 깨진다.

## 구조

```
apps/api   NestJS 11 DDD — src/modules/{identity,study,session,admin}/{domain,application,infrastructure,presentation}
           + src/shared, src/worker(BullMQ). Prisma 7 / Postgres, Redis, Socket.IO
apps/web   Next.js 16 (Cache Components), FSD
apps/admin Next.js 16 관리자 콘솔(ADR-0005), FSD. 서버에서만 API 호출
apps/mobile Expo 웹뷰 셸(ADR-0006). 웹을 띄우고 GitHub 로그인만 네이티브 → POST /auth/web-session
packages/  schema(Zod 계약) · domain(순수 비즈니스 규칙) · realtime(소켓 이벤트 타입)
           api-client(fetch 클라이언트·query key·목표 보드 동기화) · config(tsconfig·ESLint·env 파서)
           ui(디자인 토큰·UI 원시 컴포넌트, 웹·콘솔 공용)
```

- 의존 방향: `schema` ← `domain`, `realtime`, `api-client` ← apps. 패키지는 빌드 없이 TS 소스를 export한다.
- 요청/응답 형태의 단일 출처는 `@kkiri/schema`. 플랫폼 공용 규칙은 `@kkiri/domain`(순수 함수), API의 상태 변경 규칙은 각 컨텍스트 `domain/`의 애그리거트.
- API 계층 의존(도메인 순수성, 컨텍스트 간 `index.ts` 경유)은 ESLint `ddd` 프리셋이 강제한다.
- 쓰기는 REST, 전파는 소켓: 서버가 커밋 후 `session:{id}` 룸에 버전과 함께 브로드캐스트하고, 클라이언트는 버전 공백이 생기면 `?sinceVersion=`으로 따라잡는다.
- 인증은 Redis 서버 세션. 웹은 쿠키 `kkiri_session`, 서버 컴포넌트·모바일은 같은 토큰을 `Authorization: Bearer`로 보낸다.
- 관리자 콘솔은 `platform: admin` 세션(8시간)을 콘솔 서버만 갖고 Bearer로 보낸다. `/admin/**`은 이 세션 + `User.role = admin`만 통과한다(`docs/03-auth.md`).

## 작업 방식

- `apps/web/AGENTS.md`는 `next dev`가 생성하는 파일이고 커밋 대상이다. Next 16 API는 `node_modules/next/dist/docs/`를 먼저 확인한다.
- 변경 후 검토: 웹은 `fsd-reviewer`, API는 `ddd-reviewer`, `packages/schema`·`realtime` 변경은 `contract-checker` 에이전트.
- 반복 작업 절차는 스킬: `/add-api-endpoint`, `/add-web-slice`, `/prisma-migration`, `/add-realtime-event`, `/ui-design`.
- Git flow `main` ← `develop` ← `feature/*`, 커밋 접두사 `feat:` `fix:` `docs:` `refactor:` `test:` `chore:`.
- CI(`.github/workflows/ci.yml`): 포맷 → turbo lint/typecheck/test/build(Postgres 17·Redis 7) → `pnpm audit --prod --audit-level high`. 취약한 하위 의존성은 `pnpm-workspace.yaml`의 `overrides`로 고정한다.
- 배포 미설정: 웹은 Vercel 예정, API 호스팅은 미정(ADR-0004).

---
paths:
  - 'apps/api/src/**'
  - 'apps/api/prisma/**'
---

# API: 트랜잭션 · 영속성 · 마이그레이션

## 트랜잭션 경계 (UnitOfWork)

- 쓰기 유스케이스는 application 서비스에서 `this.uow.run(async () => { ... })` 한 번으로 묶는다. `UnitOfWork`는 `shared/application/unit-of-work.ts`의 포트, 구현은 `PrismaUnitOfWork`(interactive transaction + AsyncLocalStorage).
- `uow.run` 안에서 호출된 모든 repository는 자동으로 같은 트랜잭션을 쓴다(`PrismaDb.client`가 활성 tx를 돌려줌). `tx`를 인자로 넘기지 않는다. 중첩 `run`은 바깥 트랜잭션에 합류한다.
- **부수효과는 `uow.run`이 끝난 뒤**: `RealtimeEvents` 발행, `StudyCache.invalidate`(큐), 기타 외부 호출. 롤백된 변경이 브로드캐스트되면 안 된다.
- 인가·도메인 사전 검증은 트랜잭션 전에 해서 트랜잭션을 짧게 유지한다. 동시성에 영향받는 판단(정원)은 트랜잭션 안에서 잠근 뒤 다시 계산한다(`MembershipsService.decide`: `studies.lock` → `countApproved` → `membership.approve`).
- 다른 서비스가 같은 트랜잭션에 참여할 때는 그 서비스를 `uow.run` 안에서 호출한다(`ActivityService.recordCheckIn`은 체크인 트랜잭션 안에서 실행).

## SQL 작성 규칙

- 기본은 repository 안의 Prisma 클라이언트 쿼리. Prisma로 표현할 수 없거나 원자성이 필요할 때만 raw SQL.
- raw SQL은 태그드 템플릿 ``this.db.client.$queryRaw`...` `` / ``$executeRaw`...` ``만(값 자동 파라미터화). `$queryRawUnsafe`, `$executeRawUnsafe`, `Prisma.raw`, 문자열 이어붙이기 금지. 예외: `test/app.ts`의 TRUNCATE(코드 상수 테이블 목록).
- 테이블·컬럼은 Prisma 모델명 그대로 큰따옴표: `"StudySession"`, `"goalVersion"`.
- 쓰고 있는 패턴(새 코드도 같은 방식, 모두 infrastructure에만):
  - 버전 카운터: `StudySessionRepository.nextGoalVersion` — `UPDATE ... SET "goalVersion" = "goalVersion" + 1 ... RETURNING`
  - 비관적 잠금: `StudyRepository.lock` — `SELECT id FROM "Study" WHERE id = ... FOR UPDATE`
  - 멱등 생성 + 잠금: `ActivityRepository.lockStreak` — `INSERT ... ON CONFLICT DO NOTHING` 후 `SELECT ... FOR UPDATE`
  - 멱등 일괄 생성: `createMany({ skipDuplicates: true })` + unique 제약(반복 일정)
- 중복은 DB unique 제약으로 막고 repository에서 `isUniqueViolation(e)` → `DomainError('ALREADY_*')`. "먼저 조회 후 생성"으로 중복을 막지 않는다.
- 실시간 동기화에 삭제가 보여야 하는 데이터(목표)는 soft delete(`deletedAt`) + 버전 증가.
- 목록은 커서 페이지네이션(`shared/application/pagination.ts`, `limit` 최대 50).

## 시간

- 현재 시각은 `@Inject(CLOCK) clock: Clock`(`shared/domain/clock.ts`)의 `clock.now()`. application·infrastructure에서 `new Date()`/`Date.now()`로 "지금"을 읽지 않는다(테스트의 `FakeClock`이 대체). 예외: presence·타이머처럼 실제 경과 시간이 필요한 Redis 상태.
- 도메인 메서드는 시각을 인자로 받는다.
- DB는 UTC `timestamptz`. 사용자 날짜(`DailyActivity.date`)는 사용자 timezone 기준 DATE — 변환은 `shared/infrastructure/dates.ts`와 `@kkiri/domain`의 `toLocalDate`.

## 마이그레이션 (Prisma 7)

- 스키마 `apps/api/prisma/schema.prisma`, 설정 `apps/api/prisma.config.ts`, 생성 클라이언트 `src/generated/prisma`(gitignore, `db:generate`). 생성 타입은 infrastructure에서만 import한다(린트 강제).
- 개발: `pnpm --filter @kkiri/api db:migrate --name <snake_case_설명>` → `prisma/migrations/`의 SQL을 커밋한다. 이미 커밋된 마이그레이션은 수정하지 않는다.
- 배포: `db:deploy`(`prisma migrate deploy`).
- 파괴적 변경은 expand → migrate → contract.
- `prisma migrate reset`은 로컬 DB를 지운다 — 사용자가 요청할 때만.

## Redis

- Redis 접근은 infrastructure 어댑터에서만(`RedisAuthSessionStore`, `RedisLoginFlowStore`, `RedisPresenceStore`, `RedisTimerStore`, `RedisLatencyRecorder`, `RedisRateLimiter`, `RedisIdempotencyStore`). application은 포트를 쓴다.
- 키 접두어로 용도를 구분한다(`auth:sess:*`, `auth:state:*`, `presence:*`, `timer:*`, `idem:*`, `rl:*`, `latency:*`). 새 키는 TTL을 반드시 지정한다.
- 세션 토큰은 SHA-256 해시로만 저장한다. 원문 토큰·API 키를 로그나 큐 페이로드에 넣지 않는다.

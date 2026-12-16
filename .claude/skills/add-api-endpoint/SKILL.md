---
name: add-api-endpoint
description: kkiri API에 REST 엔드포인트를 추가하거나 기존 엔드포인트의 입출력을 바꿀 때 쓰는 절차. schema → domain → 서비스 → 컨트롤러 → api-client → 테스트 순서로 계층 규칙에 맞게 구현한다.
---

# API 엔드포인트 추가

`.claude/rules/backend-ddd.md`, `backend-data.md`, `packages.md`를 따른다. 아래 순서대로 진행하고, 해당 없는 단계는 건너뛴다.

## 1. 계약 (`packages/schema`)

- 해당 도메인 파일(`study.ts`, `session.ts`, `goal.ts`, `membership.ts`, `user.ts`, `session-room.ts`)에 입력 스키마(`*Input`, 쿼리는 `*Query`)와 응답 스키마를 추가하고 `index.ts`로 export.
- 새 실패 사유가 있으면 `common.ts`의 `ErrorCode`에 값 추가.
- 경계값 테스트를 `schema.test.ts`에 추가.

## 2. 규칙 (`packages/domain`) — 판단 로직이 있을 때만

- 허용/거부, 계산 규칙은 순수 함수로. 시각·timezone은 인자.
- 멤버 권한이 필요한 새 동작이면 `permissions.ts`의 `StudyAction`과 `can()` 테이블에 추가.
- 테스트로 커버리지 100% 유지: `pnpm --filter @kkiri/domain test`.

## 3. 도메인 (`apps/api/src/modules/<context>/domain`)

- 어느 컨텍스트 소관인지 먼저 정한다(identity / study / session — `.claude/rules/backend-ddd.md` 표).
- 상태를 바꾸는 규칙은 해당 애그리거트의 메서드로 추가하고 위반 시 `DomainError(code, 한국어 메시지)`. 새 애그리거트는 도입 기준을 만족할 때만.
- 저장소에 새 동작이 필요하면 repository 포트(abstract class)에 메서드를 추가한다.
- `domain/*.test.ts`에 단위 테스트(외부 I/O 없음).

## 4. 유스케이스 (`modules/<context>/application/*.service.ts`)

순서를 지킨다:

```ts
async doThing(userId: string, id: string, input: ThingInput): Promise<ThingDto> {
  const { session } = await this.access.requireSession(userId, id, 'session:do-thing'); // 인가
  session.assertSomething(this.clock.now());                                            // 도메인 규칙
  const saved = await this.uow.run(async () => {                                        // 트랜잭션
    session.doThing(input, await this.sessions.nextGoalVersion(id));
    return this.sessions.save(session);
  });
  this.events.thingChanged(id, toThingDto(saved));                                      // 커밋 후 부수효과
  return toThingDto(saved);
}
```

- 새 `ErrorCode`는 `shared/presentation/problem.filter.ts`의 `STATUS`에 HTTP 상태를 추가.
- 엔티티 → DTO 매퍼는 application(`mappers.ts`, `*.mapper.ts`). 읽기 전용 응답은 `*Queries` 포트에 메서드를 추가하고 infrastructure에서 DTO를 바로 만든다.
- 외부 의존(DB·Redis·큐·HTTP)은 `application/ports/`의 포트로만.
- 다른 컨텍스트 기능은 그 컨텍스트 `index.ts`의 공개 API로만 쓴다.

## 5. 인프라 (`modules/<context>/infrastructure`)

- repository/queries 구현은 `PrismaDb.client`로 쿼리, row ↔ 엔티티 매핑 함수는 같은 파일에.
- 중복 방지는 unique 제약 + `isUniqueViolation(e)` → `DomainError('ALREADY_...')`.
- 새 포트 구현은 `<context>.module.ts`에 `{ provide: Port, useClass: Impl }`로 연결(worker도 쓰면 `SESSION_CORE_PROVIDERS` 같은 공용 목록에).

## 6. 표현 (`modules/<context>/presentation/*.controller.ts`)

- 입력은 `@Body(new ZodPipe(ThingInput))` / `@Query(new ZodPipe(...))`.
- 로그인 사용자는 `@CurrentUser() user: AuthUser`. 공개 라우트면 `@Public()` + 필요 시 `@OptionalUser()`.
- 생성은 201(기본), 상태 변경 없는 POST는 `@HttpCode(200)`.
- 중복 제출이 위험한 POST(생성·체크인류)는 `@UseInterceptors(IdempotencyInterceptor)` 적용 여부를 판단(`sessions.controller.ts` 참고).
- 남용 위험이 있으면 `@RateLimit({ limit, windowSec, by })`.
- 컨트롤러 본문은 서비스 호출 한 줄.

## 7. 클라이언트 (`packages/api-client`)

- `client.ts`의 해당 그룹(`studies`, `sessions`, `memberships`, `me` …)에 메서드 추가. 멱등 요청은 `idempotencyKey = newIdempotencyKey()` 인자.
- 캐시 대상이면 `keys.ts`의 `queryKeys`에 키 추가. 뮤테이션 훅이 필요하면 `react/`.
- `client.test.ts`에 경로·메서드·헤더 테스트.

## 8. 공개 데이터가 바뀌는 경우

- 웹 캐시 태그(`study:{slug}` 등)에 영향이 있으면 커밋 후 `StudyCache.invalidate(slug, previousSlug)` 포트를 호출한다(BullMQ revalidate 큐).

## 9. 테스트 (`apps/api/test/<module>.e2e.test.ts`)

- `sessionFixture`/`t.login`으로 준비. 성공, 비로그인 401, 외부인 403, 검증 실패 400, 도메인 규칙 실패(해당 코드)를 확인.
- 시간 조건은 `FakeClock`으로.

## 10. 검증

```bash
pnpm --filter @kkiri/schema test && pnpm --filter @kkiri/domain test
pnpm --filter @kkiri/api exec vitest run src/modules/<context> test/<module>.e2e.test.ts
pnpm typecheck && pnpm lint   # API 린트가 DDD 계층 위반을 잡는다
```

마지막으로 `ddd-reviewer` 에이전트로 검토하고, 계약을 바꿨으면 `contract-checker`도 돌린다.

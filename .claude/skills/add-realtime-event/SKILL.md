---
name: add-realtime-event
description: 세션 룸의 Socket.IO 이벤트를 추가하거나 바꿀 때 쓰는 절차. packages/realtime 타입, 서버 발행(커밋 후), 게이트웨이, 클라이언트 반영, 버전·중복 처리, 실시간 테스트까지 다룬다.
---

# 실시간 이벤트 추가

원칙: **쓰기는 REST, 전파는 소켓**. 클라이언트가 소켓으로 데이터를 바꾸지 않는다(예외: presence heartbeat, 타이머 제어처럼 영속 데이터가 아닌 것). 설계 배경은 `docs/06-realtime.md`, ADR-0002.

## 1. 계약 (`packages/realtime/src/index.ts`)

- 서버→클라이언트는 `ServerToClientEvents`, 클라이언트→서버는 `ClientToServerEvents`에 추가. 이름은 `<대상>:<동사 과거형/상태>`(`goal:changed`, `checkin:created`).
- 페이로드 타입은 `@kkiri/schema` 타입을 재사용한다.
- 순서가 중요한 데이터는 버전을 싣는다(`GoalChangedEvent`의 `version`). 지연 측정 대상이면 `sentAt`.
- 룸은 `roomOf(sessionId)`, 사용자 개인 채널은 `userRoomOf(userId)`.

## 2. 서버 발행

- REST 쓰기에서 나가는 이벤트: `modules/session/application/ports/realtime-events.ts`(포트)에 메서드 추가 → `presentation/socket-io.realtime-events.ts`에 구현 → application 서비스에서 **`uow.run` 이후** 호출.
- 클라이언트 요청에 응답하는 이벤트: `presentation/session.gateway.ts`에 payload 검증 + 핸들러, 판단(인가 포함)은 `application/session-room.service.ts`에. 소켓 인증은 handshake에서 이미 됨.
- 상태가 Redis에만 있는 기능(presence, timer)은 `application/ports/room-state.ts` 포트 + `infrastructure/redis-room-state.ts` 구현. 상태 전이 규칙은 domain(`domain/timer.ts`처럼 순수 함수).
- 여러 API 인스턴스로 퍼지는 건 redis-io adapter가 처리한다 — 별도 pub/sub 코드를 쓰지 않는다.

## 3. 클라이언트 반영

- 병합 로직은 플랫폼 공용이므로 `packages/api-client`(`realtime.ts`, `board.ts`)에 순수 함수로 + 테스트.
- 버전 규칙: `version <= 현재 버전`은 무시, `version > 현재 + 1`이면 공백 → REST로 `?sinceVersion=` 재조회. 내 뮤테이션 응답과 브로드캐스트 중복은 버전으로 걸러진다.
- 웹 바인딩: `apps/web/src/views/session-room/ui/use-session-realtime.ts`에서 소켓 이벤트 → `queryClient.setQueryData(queryKeys.<key>(...), ...)`.
- 재연결 시 `room:join`에 `sinceVersion`을 실어 놓친 변경을 받는다 — 새 버전 데이터도 이 경로에 포함되는지 확인.

## 4. 테스트

- 서버: `apps/api/test/realtime.e2e.test.ts` 패턴 — 두 사용자를 실제 소켓으로 연결, REST 쓰기 후 상대 쪽 이벤트 수신을 Promise로 기다림. 비멤버는 룸에 못 들어가는 것도 확인.
- 병합 함수: `packages/api-client/src/realtime.test.ts` / `board.test.ts`에 순서 뒤바뀜·중복·공백 케이스.
- 시간 대기는 이벤트 Promise로. `sleep` 금지.

## 5. 검증

```bash
pnpm --filter @kkiri/realtime typecheck
pnpm --filter @kkiri/api-client test
pnpm --filter @kkiri/api exec vitest run test/realtime.e2e.test.ts
pnpm typecheck
```

`contract-checker`로 소비처 누락을 확인하고, API 변경은 `ddd-reviewer`로 검토한다.

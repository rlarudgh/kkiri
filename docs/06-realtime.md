# 06. 실시간 동기화

결정 배경은 [ADR-0002](adr/0002-rest-write-socket-fanout.md). 요약: 목표 등록·완료 같은 **쓰기는 REST**로 하고, 서버가 커밋 후 **소켓으로 전파**한다. 소켓은 "변경 알림 + presence + 타이머" 채널이다.

## 연결

- 경로: `wss://api.kkiri.dev/socket.io`, 네임스페이스 `/rt`.
- 클라이언트 옵션: `transports: ["websocket"]`(롱폴링 생략 → 다중 인스턴스에서 sticky session 불필요), `reconnectionDelay: 1000`, `reconnectionDelayMax: 10000`, 지터 기본값.
- 인증: 03-auth의 소켓 인증. 연결 시 `user:{userId}` 룸에 자동 join(강제 로그아웃·개인 알림용).
- 다중 인스턴스: `@socket.io/redis-adapter`로 `emit`이 모든 인스턴스의 같은 룸에 전달된다.

## 이벤트 계약 (`@kkiri/realtime`)

```ts
// packages/realtime/src/events.ts
import type { Goal, GoalChange, PresenceMember, TimerState, CheckIn } from '@kkiri/schema';

export type JoinAck =
  | {
      ok: true;
      mode: 'delta';
      changes: GoalChange[];
      version: number;
      serverNow: number;
      presence: PresenceMember[];
      timer: TimerState | null;
    }
  | {
      ok: true;
      mode: 'snapshot';
      goals: Goal[];
      version: number;
      serverNow: number;
      presence: PresenceMember[];
      timer: TimerState | null;
    }
  | { ok: false; code: 'FORBIDDEN' | 'NOT_FOUND' };

export interface ClientToServerEvents {
  'room:join': (
    p: { sessionId: string; sinceVersion: number | null },
    ack: (r: JoinAck) => void,
  ) => void;
  'room:leave': (p: { sessionId: string }) => void;
  'presence:heartbeat': (p: { sessionId: string; focus: 'focused' | 'idle' }) => void;
  'timer:control': (
    p: {
      sessionId: string;
      action: 'start' | 'pause' | 'resume' | 'reset';
      phase?: 'focus' | 'break';
      durationSec?: number;
    },
    ack: (r: { ok: boolean; code?: string }) => void,
  ) => void;
  'metrics:latency': (p: { samples: number[] }) => void;
}

export interface ServerToClientEvents {
  'goal:changed': (p: {
    sessionId: string;
    version: number;
    change: GoalChange;
    sentAt: number;
  }) => void;
  'presence:update': (p: { sessionId: string; members: PresenceMember[] }) => void;
  'timer:state': (p: { sessionId: string; timer: TimerState | null }) => void;
  'checkin:created': (p: { sessionId: string; checkIn: CheckIn }) => void;
  'session:updated': (p: {
    sessionId: string;
    startsAt: string;
    endsAt: string;
    canceled: boolean;
  }) => void;
}

export interface SocketData {
  userId: string;
  joinedSessions: Set<string>;
}

export const roomOf = (sessionId: string) => `session:${sessionId}` as const;
```

```ts
// packages/schema/src/goal.ts (발췌)
export const GoalChange = z.discriminatedUnion('type', [
  z.object({ type: z.literal('upsert'), goal: GoalSchema }),
  z.object({
    type: z.literal('delete'),
    goalId: z.string(),
    userId: z.string(),
    version: z.number().int(),
  }),
]);
```

서버는 `Server<ClientToServerEvents, ServerToClientEvents, {}, SocketData>`, 클라이언트는 `Socket<ServerToClientEvents, ClientToServerEvents>`로 선언해 이벤트 이름·페이로드 오타가 컴파일 에러가 되게 한다.

## 룸 입장

```ts
// apps/api/src/realtime/session.gateway.ts (개요)
@SubscribeMessage("room:join")
async join(@ConnectedSocket() socket: TypedSocket, @MessageBody() body: unknown): Promise<JoinAck> {
  const { sessionId, sinceVersion } = JoinPayload.parse(body);
  const allowed = await this.memberships.isApprovedMemberOfSession(socket.data.userId, sessionId);
  if (!allowed) return { ok: false, code: "FORBIDDEN" };

  await socket.join(roomOf(sessionId));
  socket.data.joinedSessions.add(sessionId);
  await this.presence.beat(sessionId, socket.data.userId, "focused");

  const sync = await this.goals.syncSince(sessionId, sinceVersion);
  return { ok: true, ...sync, serverNow: Date.now(), presence: await this.presence.list(sessionId), timer: await this.timer.get(sessionId) };
}
```

## version과 delta sync

### 서버

- 목표 변경 트랜잭션에서 `StudySession.goalVersion`을 +1 하고 그 값을 `Goal.version`으로 기록한다(04-data-model).
- 커밋 **후에** `goal:changed`를 emit 한다. 커밋 전에 보내면 롤백된 변경이 퍼질 수 있다.
- `syncSince(sessionId, sinceVersion)`:

| 조건                                                     | 응답                                                |
| -------------------------------------------------------- | --------------------------------------------------- |
| `sinceVersion === null` (첫 입장)                        | `snapshot`: 삭제 안 된 전체 목표                    |
| 변경분(`version > sinceVersion`) ≤ 500건                 | `delta`: 해당 목표들(tombstone은 `delete` change로) |
| 변경분 > 500건, 또는 tombstone 정리 이후(세션 종료 7일+) | `snapshot`                                          |
| `sinceVersion > 현재 goalVersion` (클라 상태 이상)       | `snapshot`                                          |

같은 목표가 여러 번 바뀌었어도 delta에는 최종 상태 한 건만 들어간다(행 단위 조회라 자연스럽게 그렇다). 전송량 절감의 근거다.

### 클라이언트 병합 규칙

TanStack Query 캐시 `["session", id, "goals"]`에 `{goals: Map<id, Goal>, version}`을 둔다. 병합 로직은 플랫폼 무관이라 `@kkiri/api-client`의 순수 함수로 두고 단위 테스트한다.

```ts
// packages/api-client/src/realtime/merge.ts
export type GoalBoard = { goals: ReadonlyMap<string, Goal>; version: number };

export type ApplyResult =
  | { kind: 'applied'; board: GoalBoard }
  | { kind: 'stale' } // version <= board.version: ignore
  | { kind: 'gap'; from: number }; // missed events: fetch delta

/** Applies one broadcast change if it is the next version; detects gaps. */
export function applyChange(board: GoalBoard, version: number, change: GoalChange): ApplyResult {
  if (version <= board.version) return { kind: 'stale' };
  if (version > board.version + 1) return { kind: 'gap', from: board.version };
  const goals = new Map(board.goals);
  if (change.type === 'upsert') goals.set(change.goal.id, change.goal);
  else goals.delete(change.goalId);
  return { kind: 'applied', board: { goals, version } };
}
```

- `stale`: 무시. 내 mutation 응답으로 이미 반영된 변경이 브로드캐스트로 다시 오는 경우가 여기에 걸린다.
- `gap`: `GET /sessions/:id/goals?sinceVersion=from`으로 채운다. 그동안 도착한 이벤트는 버퍼에 쌓았다가 응답 후 다시 적용한다. gap 요청은 세션당 동시에 하나만.
- **내 mutation 응답**: 응답의 `version`이 `board.version + 1`이면 적용, 더 크면 gap 처리. 응답 기준으로 확정하므로 낙관적 값은 이때 서버 값으로 덮인다.

### 낙관적 업데이트

```ts
// packages/api-client/src/hooks/use-toggle-goal.ts (개요)
useMutation({
  mutationFn: ({ goalId, done }) => api.goals.update(goalId, { done }, { idempotencyKey }),
  onMutate: async ({ goalId, done }) => {
    await qc.cancelQueries({ queryKey: keys.goals(sessionId) });
    const prev = qc.getQueryData<GoalBoard>(keys.goals(sessionId));
    qc.setQueryData(keys.goals(sessionId), optimisticToggle(prev, goalId, done)); // version unchanged
    return { prev };
  },
  onError: (_e, _v, ctx) => ctx?.prev && qc.setQueryData(keys.goals(sessionId), ctx.prev),
  onSuccess: (res) =>
    qc.setQueryData(keys.goals(sessionId), (b) => reconcile(b, res.version, res.goal)),
});
```

낙관적 반영은 version을 올리지 않는다. version은 서버만 부여한다.

롤백 시 그 사이 다른 사람의 변경이 덮이는 문제를 피하기 위해, 롤백은 `prev` 전체가 아니라 **해당 목표 한 건만** 이전 값으로 되돌린다(`optimisticToggle`의 역연산). 위 코드의 `ctx.prev` 복원은 단순화한 표기다.

## Presence

| 항목         | 설계                                                                                     |
| ------------ | ---------------------------------------------------------------------------------------- |
| 저장         | Redis ZSET `presence:{sessionId}`, member=`userId`, score=마지막 heartbeat 시각(ms)      |
| 상태         | Redis HASH `presence:focus:{sessionId}` userId → `focused\|idle`                         |
| heartbeat    | 클라 20초마다 `presence:heartbeat` → `ZADD` O(log N)                                     |
| 만료 판정    | 50초(heartbeat 2회 + 여유) 이상 없으면 오프라인                                          |
| 정리         | `list()` 호출 시 `ZREMRANGEBYSCORE key -inf now-50000` 후 `ZRANGE` (별도 스캔 잡 없음)   |
| 퇴장         | `room:leave`·`disconnect` 시 `ZREM` 즉시                                                 |
| 브로드캐스트 | 멤버 집합이 바뀐 경우에만 `presence:update`, 세션당 2초 디바운스(Redis `SET NX PX 2000`) |
| 접속자 수    | `ZCARD` O(1)                                                                             |

- 한 사용자가 여러 기기(웹+앱)로 접속해도 ZSET member가 userId라 한 명으로 센다. 모든 기기의 소켓이 끊겨야 퇴장 처리하도록 `disconnect` 시 `io.in(roomOf(id)).fetchSockets()`로 같은 userId가 남았는지 확인한다.
- `focus` 상태: 웹은 `visibilitychange`, 앱은 `AppState`로 판단(탭이 숨겨지면 `idle`).
- 키 TTL: 세션 `endsAt + 1h`로 `EXPIRE`를 걸어 고아 키를 남기지 않는다.

## 공유 타이머 (뽀모도로)

```ts
// packages/schema/src/timer.ts
export const TimerState = z.object({
  phase: z.enum(['focus', 'break']),
  status: z.enum(['running', 'paused']),
  durationSec: z.number().int().min(60).max(7200),
  startedAt: z.number().int().nullable(), // server ms, running일 때
  remainingSec: z.number().int(), // paused일 때 남은 시간
  updatedBy: z.string(),
  updatedAt: z.number().int(),
});
```

- 저장: Redis `timer:{sessionId}`(JSON 문자열, TTL 세션 종료 +1h).
- 서버는 상태 전이만 저장·브로드캐스트한다. **초 단위 tick을 보내지 않는다.** 클라이언트가 `startedAt + durationSec - (Date.now() + offset)`로 남은 시간을 그린다.
- 시계 보정: `offset = serverNow - (요청 시각과 응답 시각의 중간값)`. join ack마다 갱신.
- phase 종료(남은 시간 0)는 클라이언트가 각자 표시하고, 다음 phase 시작은 누군가 `timer:control start`를 보낼 때 일어난다(자동 전환은 v2).
- 제어 권한: 기본 owner만. 스터디 설정 `timerControl: "owner" | "members"`로 확장.
- 동시 제어 충돌: `updatedAt` 비교로 마지막 쓰기 승리. Lua 스크립트로 읽기-검사-쓰기를 원자적으로.

## 지연 측정 (p95 200ms 목표)

1. 서버는 `goal:changed`에 `sentAt = Date.now()`를 넣는다.
2. 클라이언트는 `receivedAt - sentAt - offset`을 계산해 버퍼에 쌓는다(서버 시계 기준으로 보정).
3. 10% 샘플링으로 30초마다 `metrics:latency {samples}` 전송.
4. 서버는 Redis에 `latency:{yyyyMMddHH}` 리스트로 쌓고, `/metrics` 또는 일일 리포트 스크립트가 p50/p95/p99를 계산한다.

측정 범위는 "서버 emit → 다른 클라이언트 수신"이다. REST 요청 시작부터 다른 화면 반영까지(엔드투엔드)는 k6 부하 테스트에서 별도로 잰다(11-quality).

## 재연결 시나리오

| 상황                       | 동작                                                                                   |
| -------------------------- | -------------------------------------------------------------------------------------- |
| 네트워크 순간 끊김         | Socket.IO 자동 재연결 → `connect` 핸들러가 참여 중인 룸마다 `room:join {sinceVersion}` |
| 앱 백그라운드 → 포그라운드 | 08-mobile의 AppState 처리: 명시적 disconnect/connect 후 같은 흐름                      |
| 서버 배포(인스턴스 교체)   | 연결 끊김 → 다른 인스턴스로 재연결 → 같은 흐름. 상태가 Redis·DB에 있어 인스턴스 무관   |
| 세션 정보 변경             | `session:updated` 수신 → 세션 쿼리 invalidate                                          |
| 멤버 자격 상실(강퇴)       | 서버가 해당 소켓을 룸에서 `leave` 시키고 `user:{id}`로 알림                            |

연결 상태는 Zustand `useConnectionStore`(`connected | reconnecting | offline`)에 두고 세션 룸 상단 배너로 보여준다.

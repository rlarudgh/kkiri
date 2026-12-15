# 09. 예약·비동기 작업 (BullMQ)

## 구조

- 큐 생산자: API 프로세스(`apps/api/src/main.ts`).
- 큐 소비자: 워커 프로세스(`apps/api/src/worker.ts`). 같은 Docker 이미지, 실행 명령만 다르다.
- Redis: API와 같은 인스턴스를 쓰되 BullMQ는 `maxmemory-policy noeviction`이 필요하다. 관리형 Redis가 이 설정을 못 하면 큐용 Redis를 분리한다(12-infra-ops).
- NestJS `@nestjs/bullmq` 모듈로 큐·프로세서를 등록한다.

## 큐 목록

| 큐              | 잡 이름                  | 트리거                                       | jobId (멱등 키)                      | 동시성 |
| --------------- | ------------------------ | -------------------------------------------- | ------------------------------------ | ------ |
| `notifications` | `session-reminder`       | 회차 생성·변경 시 `startsAt - 30분` 지연     | `reminder:{sessionId}`               | 10     |
|                 | `checkin-closing`        | 회차 생성·변경 시 `endsAt - 10분` 지연       | `closing:{sessionId}`                |        |
|                 | `membership-decided`     | 승인·거절 즉시                               | `membership:{membershipId}:{status}` |        |
|                 | `application-received`   | 신청 즉시(운영자에게)                        | `application:{membershipId}`         |        |
| `push-receipts` | `check-receipts`         | 발송 15분 후                                 | `receipts:{batchId}`                 | 2      |
| `recurrence`    | `materialize`            | 매일 03:00 KST (repeatable) + 규칙 생성 즉시 | `materialize:{recurrenceId}:{date}`  | 2      |
| `revalidate`    | `revalidate-tags`        | 공개 데이터 변경 즉시                        | 없음(중복 무해)                      | 5      |
| `cleanup`       | `purge-tombstones`       | 매일 04:00                                   | repeatable                           | 1      |
|                 | `purge-expired-sessions` | 매일 04:10 (`auth:user:*` 집합 정리)         | repeatable                           |        |

## 멱등성

- **jobId 고정**: 같은 jobId의 잡이 이미 있으면 BullMQ가 새로 추가하지 않는다. 회차 시간이 바뀌면 `queue.remove(jobId)` 후 새 delay로 다시 `add`한다.
- **실행 시점 재확인**: 잡은 "발송해도 되는지"를 실행 시점에 다시 확인한다. 회차가 취소됐거나(`canceledAt`) 시간이 바뀌어 `startsAt - 30분`과 현재 시각 차이가 2분 이상이면 아무것도 하지 않고 종료한다. 큐 조작이 실패해도 잘못된 알림이 나가지 않게 하는 안전장치다.
- **발송 기록**: Redis `sent:{jobId}:{userId}` (TTL 2일)로 재시도 시 같은 사용자에게 두 번 보내지 않는다.

```ts
// apps/api/src/jobs/session-reminder.processor.ts (개요)
@Processor('notifications')
export class NotificationsProcessor extends WorkerHost {
  async process(job: Job<{ sessionId: string }>) {
    if (job.name !== 'session-reminder') return this.route(job);
    const session = await this.sessions.findWithStudy(job.data.sessionId);
    if (!session || session.canceledAt) return { skipped: 'canceled' };
    const drift = Math.abs(session.startsAt.getTime() - 30 * 60_000 - Date.now());
    if (drift > 2 * 60_000) return { skipped: 'rescheduled' };

    const recipients = await this.memberships.approvedUserIdsWithPushTokens(session.studyId);
    const messages = recipients.flatMap(({ userId, tokens }) =>
      tokens.map((to) => ({
        to,
        title: `${session.study.title} 30분 전`,
        body: '오늘의 목표를 미리 적어 두세요.',
        data: { url: `kkiri://sessions/${session.id}` },
        channelId: 'session-reminder',
      })),
    );
    const tickets = await this.expoPush.sendChunked(messages); // ≤100 per request
    await this.receiptsQueue.add('check-receipts', { tickets }, { delay: 15 * 60_000 });
    return { sent: messages.length };
  }
}
```

## 회차 변경과 잡 동기화

| 이벤트                       | 큐 작업                                                        |
| ---------------------------- | -------------------------------------------------------------- |
| 회차 생성 (단발·materialize) | `reminder:{id}`, `closing:{id}` 추가 (이미 지난 시각이면 생략) |
| 회차 시간 변경               | 두 잡 remove → 새 delay로 add                                  |
| 회차 취소                    | 두 잡 remove                                                   |
| 반복 규칙 수정               | 삭제되는 회차들의 잡 remove, 새 회차들의 잡 add                |

DB 커밋과 큐 추가는 원자적이지 않다. 커밋 후 큐 추가에 실패하면 알림이 누락되므로, `recurrence` 일일 잡이 **향후 48시간 회차의 리마인더 잡 존재 여부를 점검해 누락분을 다시 추가**한다(reconcile). 위의 "실행 시점 재확인"과 합쳐서 양방향(누락·오발송)을 막는다.

## Expo Push 처리

- 발송: `expo-server-sdk`의 `chunkPushNotifications`로 100건씩. 액세스 토큰(`EXPO_ACCESS_TOKEN`)을 사용해 push 보안 기능을 켠다.
- 티켓 오류 `DeviceNotRegistered`: 즉시 해당 `PushToken` 삭제.
- 영수증(`check-receipts`, 15분 후): `DeviceNotRegistered` → 토큰 삭제, `MessageRateExceeded` → 재시도, `InvalidCredentials` → Sentry 알림(설정 문제).

## 재시도와 실패 처리

| 설정               | 값                                                            |
| ------------------ | ------------------------------------------------------------- |
| `attempts`         | 5                                                             |
| `backoff`          | exponential, 초기 2초                                         |
| `removeOnComplete` | `{ age: 86400, count: 1000 }`                                 |
| `removeOnFail`     | `{ age: 7 * 86400 }` (7일 보관, 원인 분석용)                  |
| 최종 실패          | `failed` 이벤트 → Sentry `captureException` + 잡 이름·id 태그 |

- 잡 페이로드에는 ID만 넣는다(사용자 AI 키, 토큰, 개인정보 금지). 필요한 데이터는 실행 시 DB에서 읽는다.
- 운영 확인: 로컬·staging에서 `bull-board`를 `/admin/queues`(관리자 Basic Auth)로 연다. 운영에서는 비활성화하고 로그·Sentry로 본다.

## 종료 처리

워커는 `SIGTERM` 시 `worker.close()`로 진행 중 잡을 마치고 종료한다(배포 시 잡 중복 실행 방지). 처리 시간이 긴 잡이 없으므로 graceful timeout 30초로 충분하다.

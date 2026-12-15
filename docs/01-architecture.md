# 01. 시스템 아키텍처

## 구성

웹과 앱은 같은 NestJS API를 쓴다. API는 REST와 WebSocket Gateway를 한 프로세스에서 제공하고, 예약 작업은 같은 코드베이스의 별도 워커 프로세스가 처리한다. Redis가 소켓 서버 간 이벤트 전달, 인증 세션, presence, rate limit, 잡 큐를 맡는다.

```mermaid
flowchart TB
  web["웹 · Next.js 16 (Vercel)<br/>공개: SSG·ISR·SSR / 로그인 영역: CSR<br/>proxy.ts 로그인 가드"]
  app["앱 · Expo (React Native)<br/>푸시, 딥링크, 복귀 시 재연결<br/>토큰은 SecureStore"]

  subgraph api["API · NestJS (호스팅 미정, ADR-0004)"]
    rest["REST<br/>Zod 검증 · 권한 가드 · 멱등성"]
    gw["Socket.IO Gateway<br/>session:{id} 룸 · presence · 타이머"]
    ai["AI 모듈<br/>사용자 키 복호화 · SSE"]
  end
  worker["Worker (같은 이미지, 별도 프로세스)<br/>BullMQ: 알림·반복 일정·재검증·정리"]

  pg[("PostgreSQL · Prisma")]
  redis[("Redis<br/>세션 · adapter pub/sub · presence<br/>rate limit · BullMQ")]
  gh["GitHub OAuth"]
  llm["사용자가 선택한 LLM provider<br/>(사용자 본인 키)"]
  expo["Expo Push → APNs·FCM"]

  web -- "REST (쿠키) · 소켓" --> api
  app -- "REST (Bearer) · 소켓" --> api
  rest --> pg
  rest --> redis
  gw --> redis
  ai --> llm
  rest --> gh
  redis --> worker
  worker --> expo
  worker -. "POST /api/revalidate" .-> web
  expo -.-> app
```

### 프로세스와 책임

| 프로세스 | 진입점                   | 책임                                                              |
| -------- | ------------------------ | ----------------------------------------------------------------- |
| web      | `apps/web`               | 페이지 렌더링, 캐시, `proxy.ts`, 재검증 엔드포인트, `.well-known` |
| api      | `apps/api/src/main.ts`   | REST, Socket.IO Gateway, OAuth 콜백, AI 스트리밍                  |
| worker   | `apps/api/src/worker.ts` | BullMQ 큐 소비. HTTP 포트를 열지 않는다                           |
| mobile   | `apps/mobile`            | 앱. API 외 서버를 직접 부르지 않는다                              |

API와 워커를 분리하는 이유: 소켓 연결이 많은 API 인스턴스가 푸시 일괄 발송 같은 CPU·네트워크 작업에 막히지 않게 하기 위해서다. 둘 다 같은 Docker 이미지로 배포하고 실행 명령만 다르다.

## 주요 시퀀스

### ① 비회원이 검색으로 들어와 신청

```mermaid
sequenceDiagram
  actor V as 탐색자
  participant W as Web
  participant A as API
  participant G as GitHub
  V->>W: GET /studies/react-study (ISR 캐시 HTML)
  V->>W: "신청" 클릭 → /app/studies/react-study/apply
  W-->>V: proxy.ts: 쿠키 없음 → 302 /login?next=/app/studies/react-study/apply
  V->>A: GET /auth/github?next=...
  A->>A: state(nonce, next) Redis 저장 10분
  A-->>V: 302 github.com/login/oauth/authorize
  V->>G: 로그인·동의
  G-->>V: 302 api/auth/github/callback?code&state
  V->>A: callback
  A->>G: code → access token → 프로필
  A->>A: User upsert, AuthSession 생성
  A-->>V: Set-Cookie kkiri_session (Domain=.kkiri.dev) + 302 next(검증 후)
  V->>W: GET /app/studies/react-study/apply
  V->>A: POST /studies/:id/applications
  A-->>V: 201 Membership(pending)
  A->>A: 운영자에게 알림 잡 등록
```

### ② 목표 토글: 낙관적 업데이트와 브로드캐스트

```mermaid
sequenceDiagram
  participant C1 as 내 클라이언트
  participant A as API
  participant DB as Postgres
  participant R as Redis adapter
  participant C2 as 다른 멤버
  C1->>C1: onMutate: 캐시에 doneAt 즉시 반영 (이전 값 보관)
  C1->>A: PATCH /goals/:id {done:true} (Idempotency-Key)
  A->>DB: tx: goalVersion+1 RETURNING, Goal 갱신(version=n)
  A->>R: emit session:{id} goal:changed {version:n, goal, sentAt}
  A-->>C1: 200 {goal, version:n}
  R-->>C2: goal:changed (n == last+1 → 적용)
  R-->>C1: goal:changed (n <= last → 무시)
  Note over C1: 실패 시 onError로 보관한 값 복원
```

### ③ 앱 백그라운드 복귀와 delta sync

```mermaid
sequenceDiagram
  participant M as 앱
  participant A as API Gateway
  M->>M: AppState background → socket.disconnect()
  Note over M: 다른 멤버들의 변경 발생 (v=42..47)
  M->>M: AppState active → socket.connect()
  M->>A: room:join {sessionId, sinceVersion: 41}
  A->>A: Goal where version > 41 (tombstone 포함)
  A-->>M: ack {mode:"delta", changes:[42..47], serverNow, presence, timer}
  M->>M: 변경분 병합, lastVersion=47, 시계 오프셋 갱신
```

### ④ 세션 30분 전 푸시 → 딥링크

```mermaid
sequenceDiagram
  participant API as API
  participant Q as BullMQ
  participant WK as Worker
  participant EX as Expo Push
  participant M as 앱
  API->>Q: StudySession 생성/수정 시 add(reminder:{sessionId}, delay=startsAt-30m)
  Q->>WK: 실행 시각 도달
  WK->>WK: 세션 취소 여부·승인 멤버·PushToken 조회
  WK->>EX: send [{to, title, data:{url:"kkiri://sessions/123"}}]
  WK->>Q: add(push-receipts, ticketIds, delay=15m)
  EX-->>M: 알림 표시
  M->>M: 탭 → 리스너가 router.push("/sessions/123")
```

## 기획서 불일치 정리

| 항목             | 기획서                                              | 결정                                                                                      |
| ---------------- | --------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| 스트릭 갱신 시점 | 흐름 7번은 "회고 저장 시", 챌린지 3번은 "체크인 시" | **체크인 시** 스트릭 갱신 + 잔디 +1. 목표 완료·회고 저장은 잔디 count만 +1(스트릭과 무관) |
| "세션" 용어      | 스터디 회차와 로그인 세션이 같은 단어               | DB·코드는 `StudySession`, 인증은 `AuthSession`(Redis 전용)                                |
| 인증 저장        | 웹은 "세션 쿠키", 앱은 "토큰"                       | 둘 다 같은 서버 세션. 웹은 쿠키, 앱은 Bearer로 같은 값을 보낸다(ADR-0001)                 |
| AI 비용          | 서비스가 LLM을 호출, 월 비용 상한                   | 사용자 개인 키(BYOK). 서비스는 LLM 비용을 부담하지 않는다(ADR-0003)                       |
| 목표 쓰기 경로   | 명시 없음                                           | 쓰기는 REST, 전파는 소켓(ADR-0002)                                                        |

## 도메인 규칙 요약

`packages/domain`에 순수 함수로 두고 API·웹·앱이 같이 쓴다.

| 규칙             | 함수                                   | 내용                                                                                          |
| ---------------- | -------------------------------------- | --------------------------------------------------------------------------------------------- |
| 세션 상태        | `getSessionStatus(session, now)`       | `scheduled` → `open`(시작 10분 전) → `live` → `ended`, `canceled`는 별도 플래그               |
| 체크인 가능 여부 | `canCheckIn(session, now)`             | `startsAt - 10분 ≤ now ≤ endsAt`, 취소된 세션 불가                                            |
| 스트릭 갱신      | `nextStreak(prev, activeAt, timezone)` | 사용자 tz 기준 날짜로 lastActiveDate가 어제면 +1, 오늘이면 유지, 그 외 1. `longest` 함께 갱신 |
| 권한             | `can(actor, action, resource)`         | owner: 스터디·일정 편집, 승인. member(approved): 목표·체크인. pending: 읽기만                 |
| 템플릿 회고      | `buildTemplateRetro(goals, checkIn)`   | AI 폴백. 완료/미완료 목록과 다음 세션 제안 문장                                               |

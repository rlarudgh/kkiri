# 04. 데이터 모델

## 원칙

- 시간은 모두 UTC `timestamptz`로 저장한다. "오늘"은 `User.timezone`(IANA, 예: `Asia/Seoul`)으로 계산한다.
- 잔디·스트릭은 조회가 잦아 집계 테이블(`DailyActivity`, `UserStreak`)에 미리 쌓는다.
- 목표(Goal)는 delta sync를 위해 soft delete(tombstone)한다. 다른 테이블은 hard delete가 기본이다.
- 모든 ID는 `cuid2`(정렬 불필요, URL 안전). 커서 정렬이 필요한 곳은 `(createdAt, id)` 조합을 쓴다.

## ER 개요

```mermaid
erDiagram
  User ||--o{ Membership : has
  Study ||--o{ Membership : has
  Study ||--o{ StudySession : schedules
  Study ||--o{ Recurrence : repeats
  Recurrence ||--o{ StudySession : materializes
  StudySession ||--o{ CheckIn : records
  StudySession ||--o{ Goal : contains
  StudySession ||--o{ Retro : summarizes
  User ||--o{ CheckIn : makes
  User ||--o{ Goal : owns
  User ||--o{ Retro : writes
  User ||--o{ DailyActivity : aggregates
  User ||--|| UserStreak : tracks
  User ||--o{ PushToken : registers
  User ||--o{ UserAiCredential : stores
  User ||--o{ AiUsage : logs
  Study ||--o{ Invite : issues
```

## Prisma 스키마 초안

```prisma
// apps/api/prisma/schema.prisma

generator client {
  provider        = "prisma-client-js"
  previewFeatures = ["fullTextSearchPostgres"]
}

datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
}

enum StudyMode {
  online
  offline
  hybrid
}

enum StudyStatus {
  recruiting // 모집 중 (공개 목록 노출)
  active     // 모집 마감, 운영 중
  archived   // 종료
}

enum MemberRole {
  owner
  member
}

enum MemberStatus {
  pending
  approved
  rejected
  left
}

enum CheckInMethod {
  button
  qr
}

enum Platform {
  ios
  android
}

enum AiProvider {
  anthropic
  openai
}

enum CredentialStatus {
  active
  invalid
}

model User {
  id          String   @id @default(cuid())
  githubId    BigInt   @unique
  username    String   @unique // GitHub login, 공개 프로필 경로
  displayName String?
  avatarUrl   String?
  timezone    String   @default("Asia/Seoul")
  aiDefaultProvider AiProvider? // 회고에 쓸 기본 provider (10-ai-retro)
  aiDailyLimit      Int         @default(30) // 사용자가 조정하는 AI 일일 호출 상한 (1..100)
  role              UserRole    @default(user) // 플랫폼 관리자 여부 (03-auth 관리자 콘솔)
  suspendedAt       DateTime?   @db.Timestamptz(3) // 관리자가 정지한 시각, 있으면 로그인 불가
  createdAt   DateTime @default(now()) @db.Timestamptz(3)
  updatedAt   DateTime @updatedAt @db.Timestamptz(3)

  memberships   Membership[]
  checkIns      CheckIn[]
  goals         Goal[]
  retros        Retro[]
  activities    DailyActivity[]
  streak        UserStreak?
  pushTokens    PushToken[]
  aiCredentials UserAiCredential[]
  aiUsages      AiUsage[]
}

model Study {
  id          String      @id @default(cuid())
  slug        String      @unique // 상세 URL, 변경 시 이전 slug는 StudySlugHistory로
  title       String      @db.VarChar(80)
  description String      @db.VarChar(5000)
  tags        String[]    // 소문자 정규화: ["react", "typescript"]
  mode        StudyMode
  region      String?     // offline/hybrid일 때 필수 (앱 레벨 검증)
  capacity    Int         // 2..50
  status      StudyStatus @default(recruiting)
  timezone    String      @default("Asia/Seoul") // 일정 표시 기준
  hiddenAt    DateTime?   @db.Timestamptz(3)     // 관리자가 보관한 동안 설정, 스터디장은 상태를 바꿀 수 없음
  createdAt   DateTime    @default(now()) @db.Timestamptz(3)
  updatedAt   DateTime    @updatedAt @db.Timestamptz(3)

  memberships  Membership[]
  sessions     StudySession[]
  recurrences  Recurrence[]
  invites      Invite[]
  slugHistory  StudySlugHistory[]

  @@index([status, createdAt(sort: Desc), id(sort: Desc)])
  @@index([tags], type: Gin)
}

model StudySlugHistory {
  slug    String @id
  studyId String
  study   Study  @relation(fields: [studyId], references: [id], onDelete: Cascade)
}

model Membership {
  id             String       @id @default(cuid())
  userId         String
  studyId        String
  role           MemberRole   @default(member)
  status         MemberStatus @default(pending)
  appliedMessage String?      @db.VarChar(500)
  decidedAt      DateTime?    @db.Timestamptz(3)
  createdAt      DateTime     @default(now()) @db.Timestamptz(3)

  user  User  @relation(fields: [userId], references: [id], onDelete: Cascade)
  study Study @relation(fields: [studyId], references: [id], onDelete: Cascade)

  @@unique([userId, studyId])
  @@index([studyId, status])
}

model Invite {
  code      String    @id // 8자 base62, /i/[code]
  studyId   String
  expiresAt DateTime? @db.Timestamptz(3)
  createdAt DateTime  @default(now()) @db.Timestamptz(3)

  study Study @relation(fields: [studyId], references: [id], onDelete: Cascade)
}

/// 반복 규칙. 실제 회차(StudySession)는 워커가 앞으로 8주치를 미리 만든다.
model Recurrence {
  id          String    @id @default(cuid())
  studyId     String
  weekdays    Int[]     // 0=일 .. 6=토 (Study.timezone 기준)
  startTime   String    // "20:00" (Study.timezone 기준 벽시계 시각)
  durationMin Int       // 30..480
  startsOn    DateTime  @db.Date
  until       DateTime? @db.Date
  createdAt   DateTime  @default(now()) @db.Timestamptz(3)

  study    Study          @relation(fields: [studyId], references: [id], onDelete: Cascade)
  sessions StudySession[]
}

model StudySession {
  id           String    @id @default(cuid())
  studyId      String
  recurrenceId String?
  startsAt     DateTime  @db.Timestamptz(3)
  endsAt       DateTime  @db.Timestamptz(3)
  canceledAt   DateTime? @db.Timestamptz(3)
  goalVersion  Int       @default(0) // 목표 변경마다 +1, Goal.version의 출처
  createdAt    DateTime  @default(now()) @db.Timestamptz(3)

  study      Study       @relation(fields: [studyId], references: [id], onDelete: Cascade)
  recurrence Recurrence? @relation(fields: [recurrenceId], references: [id], onDelete: SetNull)
  checkIns   CheckIn[]
  goals      Goal[]
  retros     Retro[]

  @@unique([recurrenceId, startsAt]) // materialize 멱등성
  @@index([studyId, startsAt])
  @@index([startsAt]) // 다가오는 세션 조회, 리마인더 스캔
}

model CheckIn {
  sessionId String
  userId    String
  method    CheckInMethod
  checkedAt DateTime      @default(now()) @db.Timestamptz(3)

  session StudySession @relation(fields: [sessionId], references: [id], onDelete: Cascade)
  user    User         @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@id([sessionId, userId]) // 중복 체크인 방지
  @@index([userId, checkedAt])
}

model Goal {
  id        String    @id @default(cuid())
  sessionId String
  userId    String
  content   String    @db.VarChar(200)
  position  Int       // 본인 목록 내 정렬
  doneAt    DateTime? @db.Timestamptz(3)
  version   Int       // 마지막으로 변경된 시점의 StudySession.goalVersion
  deletedAt DateTime? @db.Timestamptz(3) // tombstone
  createdAt DateTime  @default(now()) @db.Timestamptz(3)
  updatedAt DateTime  @updatedAt @db.Timestamptz(3)

  session StudySession @relation(fields: [sessionId], references: [id], onDelete: Cascade)
  user    User         @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@index([sessionId, version])
  @@index([sessionId, userId, position])
}

model Retro {
  sessionId String
  userId    String
  content   String   @db.VarChar(5000)
  aiDraft   String?  @db.VarChar(5000)
  draftKind String?  // "ai" | "template"
  createdAt DateTime @default(now()) @db.Timestamptz(3)
  updatedAt DateTime @updatedAt @db.Timestamptz(3)

  session StudySession @relation(fields: [sessionId], references: [id], onDelete: Cascade)
  user    User         @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@id([sessionId, userId])
}

model DailyActivity {
  userId String
  date   DateTime @db.Date // 사용자 timezone 기준 날짜
  count  Int      @default(0)

  user User @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@id([userId, date])
}

model UserStreak {
  userId         String    @id
  current        Int       @default(0)
  longest        Int       @default(0)
  lastActiveDate DateTime? @db.Date

  user User @relation(fields: [userId], references: [id], onDelete: Cascade)
}

model PushToken {
  token      String   @id // ExponentPushToken[...]
  userId     String
  platform   Platform
  createdAt  DateTime @default(now()) @db.Timestamptz(3)
  lastSeenAt DateTime @default(now()) @db.Timestamptz(3)

  user User @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@index([userId])
}

/// 사용자 개인 LLM API 키. 평문은 절대 저장하지 않는다 (10-ai-retro).
model UserAiCredential {
  id              String           @id @default(cuid())
  userId          String
  provider        AiProvider
  model           String           // provider별 허용 목록 내 값
  encryptedKey    Bytes            // AES-256-GCM ciphertext (데이터 키로 암호화)
  keyIv           Bytes            // 12 bytes
  keyAuthTag      Bytes            // 16 bytes
  wrappedDataKey  Bytes            // 마스터 키로 감싼 데이터 키
  masterKeyVersion Int             // 마스터 키 회전용
  keyLast4        String           @db.VarChar(4)
  status          CredentialStatus @default(active)
  lastValidatedAt DateTime         @db.Timestamptz(3)
  createdAt       DateTime         @default(now()) @db.Timestamptz(3)
  updatedAt       DateTime         @updatedAt @db.Timestamptz(3)

  user User @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@unique([userId, provider])
}

model AiUsage {
  id           String     @id @default(cuid())
  userId       String
  sessionId    String
  provider     AiProvider
  model        String
  inputTokens  Int?
  outputTokens Int?
  latencyMs    Int
  outcome      String     // "ok" | "cached" | "fallback:<reason>"
  createdAt    DateTime   @default(now()) @db.Timestamptz(3)

  user User @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@index([userId, createdAt])
}
```

## 핵심 쓰기 경로

### 목표 변경과 version 부여

목표 생성·수정·완료·삭제는 모두 같은 트랜잭션 패턴을 따른다. 세션 행의 카운터를 원자적으로 올려서 version을 받는다. 세션 행 하나에 쓰기가 몰리지만, 한 세션은 많아야 수십 명이라 경합이 문제되지 않는다.

```ts
// apps/api/src/goals/goal.repository.ts (개요)
async function toggleGoal(goalId: string, userId: string, done: boolean) {
  return prisma.$transaction(async (tx) => {
    const goal = await tx.goal.findFirstOrThrow({ where: { id: goalId, userId, deletedAt: null } });
    const [{ goalVersion }] = await tx.$queryRaw<{ goalVersion: number }[]>`
      UPDATE "StudySession" SET "goalVersion" = "goalVersion" + 1
      WHERE id = ${goal.sessionId} RETURNING "goalVersion"`;
    return tx.goal.update({
      where: { id: goalId },
      data: { doneAt: done ? new Date() : null, version: goalVersion },
    });
  });
}
```

- 삭제는 `deletedAt = now(), version = 새 version`. delta 조회에 tombstone으로 포함된다.
- tombstone은 세션 종료 7일 후 `cleanup` 잡이 hard delete한다. 그 이후 오래된 `sinceVersion`으로 요청하면 snapshot으로 응답한다(06-realtime).

### 체크인과 스트릭·잔디

```ts
// 하나의 트랜잭션
// 1. CheckIn insert (PK 충돌 → 409 ALREADY_CHECKED_IN)
// 2. localDate = toLocalDate(now, user.timezone)
// 3. DailyActivity upsert: count + 1
// 4. UserStreak: SELECT ... FOR UPDATE → nextStreak(prev, localDate) → update
```

- `canCheckIn(session, now)`(domain)으로 시간 창을 먼저 검사한다.
- 같은 날 다른 스터디 체크인이 또 있어도 `nextStreak`은 "오늘이면 유지"라 스트릭은 한 번만 오른다. 잔디 count는 오른다.
- 목표 완료·회고 저장은 `DailyActivity.count`만 +1 한다(취소 시 되돌리지 않는다: 잔디는 "활동 흔적"이라 단조 증가로 단순화).

### 반복 일정 materialize

- `Recurrence` 생성 시 즉시 향후 8주치를, 이후 매일 03:00(KST) `recurrence` 잡이 8주 창을 채운다.
- 계산: `Study.timezone`의 벽시계 시각(`startTime`)을 날짜별로 UTC로 변환한다. DST가 있는 지역도 매 회차 같은 현지 시각이 되도록 회차마다 변환한다(`@date-fns/tz`).
- `@@unique([recurrenceId, startsAt])`로 잡이 두 번 돌아도 중복 생성되지 않는다(`createMany({ skipDuplicates: true })`).
- 규칙 수정: 아직 시작하지 않았고 체크인·목표가 없는 미래 회차만 삭제 후 재생성. 나머지는 보존한다. 개별 회차 취소는 `canceledAt`.
- 회차가 생성·변경·취소되면 리마인더 잡을 등록·재등록·삭제한다(09-jobs).

### QR 체크인

- 운영자 화면이 `token = base64url(HMAC_SHA256(QR_SECRET, sessionId + ":" + floor(now/30s)))`을 30초마다 QR로 표시한다.
- 앱이 스캔해 `POST /sessions/:id/check-ins {method:"qr", token}`.
- 서버는 현재 윈도우와 직전 윈도우 두 값만 허용한다(스캔 직후 경계 통과 허용). 화면 캡처 공유를 30~60초 안으로 제한하는 정도의 방어다.

## 인덱스와 쿼리 메모

| 쿼리                                  | 인덱스 / 방식                                                                   |
| ------------------------------------- | ------------------------------------------------------------------------------- |
| 탐색: 모집 중, 태그 필터, 최신순 커서 | `tags` GIN + `(status, createdAt desc, id desc)`. `WHERE tags @> ARRAY[...]`    |
| 지역 필터                             | 값 종류가 적어 별도 인덱스 없이 시작. 1만 건 시드로 측정 후 필요 시 추가        |
| 다가오는 내 세션                      | Membership(userId, approved) → StudySession `(studyId, startsAt)`               |
| delta sync                            | Goal `(sessionId, version)` 범위 스캔                                           |
| 잔디 1년치                            | DailyActivity PK `(userId, date)` 범위 스캔, 최대 366행                         |
| 멤버별 출석률(관리 화면)              | CheckIn `GROUP BY userId` + 해당 기간 세션 수. 스터디당 수백 행이라 실시간 집계 |

GIN 인덱스는 Prisma의 `@@index(type: Gin)`로 선언하고, 생성된 마이그레이션 SQL을 PR에서 확인한다.

## 시드 데이터

- `apps/api/prisma/seed.ts`: 사용자 200명, 스터디 1만 건(태그·지역 분포 랜덤), 최근 4주 세션·체크인·목표.
- `@faker-js/faker`에 고정 seed를 줘 재현 가능하게 한다. 탐색 API p95 측정(11-quality)에 같은 시드를 쓴다.

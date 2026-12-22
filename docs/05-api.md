# 05. REST API

## 공통 규약

- Base URL: `https://api.kkiri.dev/v1`. 버전은 경로에 둔다(앱 구버전이 OTA 전까지 남아 있으므로 breaking change는 `/v2`로).
- NestJS 11 + Express 어댑터. 모듈: `auth`, `users`, `studies`, `memberships`, `sessions`, `check-ins`, `goals`, `retros`, `push`, `ai`, `realtime`, `jobs`, `health`.
- 요청·응답 본문은 JSON, 필드는 camelCase, 시간은 ISO 8601 UTC 문자열.
- 모든 입력은 `@kkiri/schema`의 Zod 스키마로 검증한다. DTO 클래스를 따로 만들지 않는다.

### 검증 파이프

```ts
// apps/api/src/shared/presentation/zod.pipe.ts
import { PipeTransform, BadRequestException } from "@nestjs/common";
import type { ZodType } from "zod";

/** Validates and parses input with a shared @kkiri/schema schema. */
export class ZodPipe<T> implements PipeTransform<unknown, T> {
  constructor(private readonly schema: ZodType<T>) {}

  transform(value: unknown): T {
    const result = this.schema.safeParse(value);
    if (!result.success) {
      throw new BadRequestException({ code: "VALIDATION_FAILED", issues: result.error.issues });
    }
    return result.data;
  }
}

// usage
@Post()
create(@Body(new ZodPipe(CreateStudyInput)) body: CreateStudyInput, @CurrentUser() user: AuthUser) { ... }
```

응답 스키마는 통합 테스트에서 `ResponseSchema.parse(body)`로 검증한다(런타임 직렬화 비용은 운영에서 생략).

### 에러 형식 (RFC 9457)

```http
HTTP/1.1 409 Conflict
Content-Type: application/problem+json

{
  "type": "https://kkiri.dev/errors/already-checked-in",
  "title": "Already checked in",
  "status": 409,
  "code": "ALREADY_CHECKED_IN",
  "detail": "이미 이 세션에 체크인했습니다."
}
```

`code`는 `@kkiri/schema`의 `ErrorCode` enum이고 클라이언트는 이 값으로 분기한다. 전역 예외 필터가 Nest 예외·Prisma 에러(`P2002` unique 위반 → 409 등)를 이 형식으로 바꾼다.

| code                     | status | 상황                                              |
| ------------------------ | ------ | ------------------------------------------------- |
| `UNAUTHORIZED`           | 401    | 세션 없음·만료                                    |
| `FORBIDDEN`              | 403    | 권한 부족, Origin 불일치                          |
| `NOT_FOUND`              | 404    |                                                   |
| `VALIDATION_FAILED`      | 400    | Zod 검증 실패 (`issues` 포함)                     |
| `RATE_LIMITED`           | 429    | `Retry-After` 헤더 포함                           |
| `REQUEST_IN_PROGRESS`    | 409    | 같은 Idempotency-Key 요청 처리 중, 동시 요청 충돌 |
| `ALREADY_APPLIED`        | 409    | 신청 중복                                         |
| `ALREADY_MEMBER`         | 409    | 이미 멤버(신청·초대 수락)                         |
| `STUDY_FULL`             | 409    | 정원 초과                                         |
| `STUDY_NOT_RECRUITING`   | 409    | 모집 마감 스터디에 신청                           |
| `ALREADY_CHECKED_IN`     | 409    |                                                   |
| `CHECK_IN_WINDOW_CLOSED` | 422    | 체크인 시간 창 밖                                 |
| `QR_TOKEN_INVALID`       | 422    |                                                   |
| `SESSION_LOCKED`         | 422    | 종료·잠긴 세션 수정                               |
| `SLUG_TAKEN`             | 409    | 현재 또는 과거에 쓰인 주소                        |
| `INVITE_EXPIRED`         | 410    | 만료된 초대 링크                                  |
| `ACCOUNT_SUSPENDED`      | 403    | 정지된 계정의 로그인                              |
| `INTERNAL`               | 500    |                                                   |
| `AI_KEY_MISSING`         | 422    | (예정) AI 키 미등록 — 폴백으로 처리, 10-ai-retro  |
| `AI_KEY_INVALID`         | 422    | (예정) provider 검증 실패                         |

### 커서 페이지네이션

```json
{ "items": [ ... ], "nextCursor": "MjAyNi0xMi0xNVQxMjowMDowMC4wMDBafGNseDEyMw" }
```

- 커서 = `base64url(createdAt.toISOString() + "|" + id)`. 클라이언트에게는 불투명 문자열이다.
- 쿼리: `WHERE (createdAt, id) < (:c, :id) ORDER BY createdAt DESC, id DESC LIMIT :limit + 1`. 한 건 더 읽어 다음 페이지 존재 여부를 판단한다.
- `limit` 기본 20, 최대 50.

### 멱등성

네트워크 재시도로 중복 생성되면 안 되는 요청(`POST /goals`, `POST /check-ins`, `POST /applications`)은 `Idempotency-Key`(UUID) 헤더를 받는다.

- Redis `idem:{userId}:{key}` → 첫 응답(status, body) 24시간 저장.
- 처리 중 같은 키가 오면 409 `REQUEST_IN_PROGRESS`.
- 클라이언트(api-client)는 mutation마다 키를 생성하고 재시도 시 같은 키를 재사용한다.

### Rate limit

Redis 고정 윈도우 카운터(`INCR` + `EXPIRE`)를 Nest 가드로 구현한다.

| 대상              | 한도              | 키     |
| ----------------- | ----------------- | ------ |
| 인증 엔드포인트   | 20/분             | IP     |
| 일반 API (인증됨) | 120/분            | userId |
| 비인증 공개 조회  | 60/분             | IP     |
| AI 초안 생성      | 3/분, 30/일(기본) | userId |

## 엔드포인트

표기: 🔓 공개, 🔐 로그인, 👑 스터디 owner, 👥 approved 멤버, 🛡 관리자 콘솔 세션(03-auth).

### Auth

| 메서드 | 경로                    | 권한 | 설명                                                                                          |
| ------ | ----------------------- | ---- | --------------------------------------------------------------------------------------------- |
| GET    | `/auth/github`          | 🔓   | `?next=&client=web\|mobile\|admin&code_challenge=` → GitHub                                   |
| GET    | `/auth/github/callback` | 🔓   | 세션 생성, 웹은 쿠키+302, 앱은 `kkiri://` 302, 콘솔은 `ADMIN_ORIGIN` 302. 거부 시 `?error=`   |
| POST   | `/auth/mobile/exchange` | 🔓   | `{code, codeVerifier}` → `{token}` (앱·콘솔 공용)                                             |
| POST   | `/auth/web-session`     | 🔐   | 앱 세션(Bearer, ios·android)을 웹뷰 쿠키로 설정 `?next=` → 302 `WEB_ORIGIN`+`next` (ADR-0006) |
| POST   | `/auth/logout`          | 🔐   | 현재 세션 삭제 (`?all=true` 전체)                                                             |
| GET    | `/me`                   | 🔐   | 내 정보, 스트릭, 알림 설정, AI 키 등록 여부                                                   |
| PATCH  | `/me`                   | 🔐   | `{timezone, displayName}`                                                                     |
| DELETE | `/me`                   | 🔐   | 탈퇴                                                                                          |

### Users

| 메서드 | 경로                                  | 권한 | 설명                               |
| ------ | ------------------------------------- | ---- | ---------------------------------- |
| GET    | `/users/:username`                    | 🔓   | 공개 프로필, 참여 스터디(공개분만) |
| GET    | `/users/:username/activity?year=2026` | 🔓   | 잔디 `[{date, count}]`             |

### Studies

| 메서드 | 경로                                            | 권한 | 설명                                           |
| ------ | ----------------------------------------------- | ---- | ---------------------------------------------- |
| GET    | `/studies?tag=&region=&mode=&q=&cursor=&limit=` | 🔓   | 탐색. `tag` 복수 허용(AND)                     |
| GET    | `/studies/featured`                             | 🔓   | 랜딩용 활성 스터디 6개(주간 활성도 순)         |
| GET    | `/studies/:slug`                                | 🔓   | 상세. 이전 slug면 `301` + `Location`           |
| POST   | `/studies`                                      | 🔐   | 개설(작성자는 owner로 Membership 생성)         |
| PATCH  | `/studies/:id`                                  | 👑   | 수정 → 웹 재검증 요청                          |
| DELETE | `/studies/:id`                                  | 👑   | `archived`로 전환(hard delete 안 함)           |
| GET    | `/studies/:id/members`                          | 👥   | 멤버 목록 + 출석률                             |
| POST   | `/studies/:id/applications`                     | 🔐   | 신청 `{message}` → Membership(pending)         |
| POST   | `/studies/:id/invites`                          | 👑   | 초대 링크 생성 `{expiresInDays: 1~30 \| null}` |
| GET    | `/studies/:id/invites`                          | 👑   | 만료되지 않은 초대 링크 목록                   |
| GET    | `/invites/:code`                                | 🔓   | 초대 미리보기 `{code, expiresAt, study}`       |
| POST   | `/invites/:code/accept`                         | 🔐   | 초대로 참여 → `MyMembership`(approved)         |
| DELETE | `/invites/:code`                                | 👑   | 초대 링크 삭제                                 |

### Memberships

| 메서드 | 경로               | 권한 | 설명                                            |
| ------ | ------------------ | ---- | ----------------------------------------------- |
| GET    | `/me/memberships`  | 🔐   | 내 스터디 목록(상태 포함)                       |
| PATCH  | `/memberships/:id` | 👑   | `{status: approved\|rejected}` → 신청자 알림 잡 |
| DELETE | `/memberships/:id` | 🔐   | 본인 탈퇴(`left`) 또는 owner의 강퇴             |

초대 링크(8자 base62, CSPRNG)로 참여하면 승인 없이 바로 `approved`가 된다. 모집 상태(`recruiting`/`active`)와 무관하게 쓸 수 있고, 대기·거절·탈퇴 상태에서도 다시 참여할 수 있다. 정원 검사는 승인과 같은 스터디 잠금 안에서 한다. 만료된 링크는 410 `INVITE_EXPIRED`, 없는 코드·보관된 스터디는 404.

승인 시 정원(`capacity`) 검사는 트랜잭션 안에서 approved 수를 세어 `STUDY_FULL`을 낸다.

### Study sessions

| 메서드 | 경로                              | 권한 | 설명                                                          |
| ------ | --------------------------------- | ---- | ------------------------------------------------------------- |
| GET    | `/studies/:id/sessions?from=&to=` | 👥   | 캘린더 범위 조회(최대 92일)                                   |
| GET    | `/me/sessions/upcoming`           | 🔐   | 대시보드: 다가오는 세션 + 오늘 체크인 여부                    |
| POST   | `/studies/:id/sessions`           | 👑   | 단발 회차 생성                                                |
| POST   | `/studies/:id/recurrences`        | 👑   | 반복 규칙 생성 → 8주 materialize                              |
| PATCH  | `/recurrences/:id`                | 👑   | 규칙 수정(미래·빈 회차만 재생성)                              |
| PATCH  | `/sessions/:id`                   | 👑   | 시간 변경, `{canceled: true}`                                 |
| GET    | `/sessions/:id`                   | 👥   | 세션 룸 초기 데이터: 세션, 목표 snapshot+version, 체크인 목록 |
| GET    | `/sessions/:id/qr-token`          | 👑   | 현재 QR 토큰과 만료 시각                                      |

### Check-ins

| 메서드 | 경로                      | 권한 | 설명                                                          |
| ------ | ------------------------- | ---- | ------------------------------------------------------------- |
| POST   | `/sessions/:id/check-ins` | 👥   | `{method:"button"}` 또는 `{method:"qr", token}` → 스트릭 갱신 |

응답: `{checkIn, streak: {current, longest}}`. 소켓 `checkin:created` 브로드캐스트.

### Goals

| 메서드 | 경로                                | 권한 | 설명                              |
| ------ | ----------------------------------- | ---- | --------------------------------- |
| GET    | `/sessions/:id/goals?sinceVersion=` | 👥   | delta 또는 snapshot (06-realtime) |
| POST   | `/sessions/:id/goals`               | 👥   | `{content}` → `{goal, version}`   |
| PATCH  | `/goals/:id`                        | 본인 | `{content?, done?, position?}`    |
| DELETE | `/goals/:id`                        | 본인 | tombstone                         |

목표는 세션이 `ended` 된 뒤 24시간까지만 수정할 수 있다(회고 작성 시간 여유).

### Retros

| 메서드 | 경로                        | 권한 | 설명                                         |
| ------ | --------------------------- | ---- | -------------------------------------------- |
| POST   | `/sessions/:id/retro/draft` | 👥   | SSE 스트림 (10-ai-retro)                     |
| PUT    | `/sessions/:id/retro`       | 👥   | `{content, draftKind?}` 저장 → 잔디 +1(최초) |
| GET    | `/sessions/:id/retro`       | 👥   | 내 회고                                      |

### Push · AI 키

| 메서드 | 경로                           | 권한 | 설명                                                     |
| ------ | ------------------------------ | ---- | -------------------------------------------------------- |
| PUT    | `/me/push-tokens`              | 🔐   | `{token, platform}` upsert                               |
| DELETE | `/me/push-tokens/:token`       | 🔐   | 로그아웃 시                                              |
| GET    | `/me/ai-credentials`           | 🔐   | `[{provider, model, keyLast4, status, lastValidatedAt}]` |
| PUT    | `/me/ai-credentials/:provider` | 🔐   | `{apiKey, model}` → 검증 후 암호화 저장                  |
| DELETE | `/me/ai-credentials/:provider` | 🔐   | 즉시 삭제                                                |
| GET    | `/ai/models`                   | 🔓   | provider별 허용 모델 목록                                |

### Admin

모두 🛡. 응답 스키마는 `@kkiri/schema`의 `admin.ts`.

| 메서드 | 경로                 | 설명                                                                                                                         |
| ------ | -------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| GET    | `/admin/stats`       | 사용자 수·7일 가입·정지 수, 상태별 스터디 수, 7일 세션·체크인 수                                                             |
| GET    | `/admin/studies`     | `?q=&status=&cursor=&limit=` 보관된 스터디 포함 전체                                                                         |
| PATCH  | `/admin/studies/:id` | `{status}` — `archived`면 공개 페이지에서 숨기고 스터디장의 상태 변경을 막음(403), 다른 상태로 되돌리면 해제. 웹 캐시 재검증 |
| GET    | `/admin/users`       | `?q=&suspended=true\|false&cursor=&limit=`                                                                                   |
| PATCH  | `/admin/users/:id`   | `{suspended}` — 정지 시 전 세션 삭제, 관리자는 정지 불가(403)                                                                |

### 운영

| 메서드 | 경로            | 설명                                     |
| ------ | --------------- | ---------------------------------------- |
| GET    | `/health/live`  | 프로세스 생존                            |
| GET    | `/health/ready` | Postgres·Redis 연결 확인 (배포 헬스체크) |

## 웹 재검증 연동

스터디 수정·상태 변경·멤버 수 변경 시 웹 캐시를 무효화한다.

```ts
// apps/api/src/modules/study/infrastructure/bullmq-study-cache.ts (개요)
async invalidate(study: { slug: string; previousSlug?: string }) {
  const tags = [`study:${study.slug}`, "studies:featured"];
  if (study.previousSlug) tags.push(`study:${study.previousSlug}`);
  await this.revalidateQueue.add("revalidate", { tags }, { attempts: 5, backoff: { type: "exponential", delay: 2000 } });
}
```

- 요청 응답을 웹 호출에 묶지 않는다. 큐에 넣고 바로 응답하며, 워커가 `POST {WEB_ORIGIN}/api/revalidate`(`x-revalidate-secret`)를 재시도한다.
- 웹 측 라우트는 `{tags: string[]}`를 받고 `study:`, `user:`, `studies:` 접두사만 허용한다.

## 로깅·추적

- 요청마다 `x-request-id`(없으면 생성)를 pino 로그와 Sentry 태그에 남긴다.
- 로그에 요청 본문을 남기지 않는다. 헤더 `authorization`, `cookie`, 본문 `apiKey`는 pino `redact`로 가린다.

---
paths:
  - 'apps/api/**'
  - 'packages/domain/**'
---

# API: DDD 계층

`apps/api/src`는 bounded context별 4계층 구조다. 계층 의존은 `@kkiri/config/eslint`의 `ddd` 프리셋(eslint-plugin-boundaries + no-restricted-imports)이 강제한다 — `pnpm --filter @kkiri/api lint`가 통과해야 한다.

```
src/
  modules/<context>/          identity · study · session · admin
    domain/                   엔티티·애그리거트, 값 규칙, repository 포트(abstract class)
    application/              유스케이스 서비스, ports/(외부 의존 포트), DTO 매퍼
    infrastructure/           Prisma repository·query, Redis·BullMQ·HTTP 어댑터
    presentation/             컨트롤러, 게이트웨이, 소켓 발행 어댑터
    <context>.module.ts       DI 연결 (포트 → 구현)
    index.ts                  다른 컨텍스트가 쓸 수 있는 공개 API
  shared/
    domain/                   DomainError, Clock 포트
    application/              UnitOfWork, 페이지네이션, Logger 토큰, 요청 가드 포트
    config/                   env 스키마
    infrastructure/           Prisma(UnitOfWork 구현, PrismaDb), Redis, 큐, InfrastructureModule
    presentation/             ProblemFilter, ZodPipe, 데코레이터, 가드, 인터셉터, AuthUser
  worker/                     BullMQ 프로세서 + WorkerModule (조립 루트)
  app.module.ts, main.ts      API 조립 루트
```

## 컨텍스트

| 컨텍스트   | 책임                                                       | 공개 API (`index.ts`)                                                     |
| ---------- | ---------------------------------------------------------- | ------------------------------------------------------------------------- |
| `identity` | GitHub 로그인, 서버 세션, 사용자 프로필, 관리자 인가·정지  | `AuthService`, `AuthGuard`, `AdminOnly`, `UserModeration`, 토큰/쿠키 파서 |
| `study`    | 모집, 신청·승인·탈퇴, 스터디 단위 인가                     | `StudyAccess`, `StudyModeration`, `StudyModule`                           |
| `session`  | 일정·반복, 체크인, 목표 보드, 실시간 룸, 활동(잔디·스트릭) | `SessionMaintenance`, `SESSION_CORE_PROVIDERS`                            |
| `admin`    | 관리자 콘솔 읽기 모델(통계·목록)과 `/admin` 엔드포인트     | `AdminModule`(조립 루트 전용)                                             |

`/admin` 컨트롤러는 클래스에 `@AdminOnly()`를 붙인다(관리자 콘솔 세션 + 매 요청 role 확인). 쓰기는 데이터를 가진 컨텍스트의 `*Moderation` 서비스에 위임한다.

다른 컨텍스트는 `index.ts`로만 가져온다(`import { StudyAccess } from '../../study'`). 다른 컨텍스트의 domain·infrastructure를 직접 import하면 린트가 막는다.

## 의존 규칙 (린트로 강제)

| from                          | 허용                                                                                                                                             |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| domain                        | 같은 컨텍스트 domain, shared/domain. **`@nestjs/*`·Prisma·ioredis·`node:*` 금지**                                                                |
| application                   | 같은 컨텍스트 domain·application, shared 커널(domain·application·config), 다른 컨텍스트 `index.ts`. Prisma·ioredis·bullmq·socket.io·express 금지 |
| infrastructure                | 같은 컨텍스트 domain·application·infrastructure, shared 커널 + shared/infrastructure, `generated`                                                |
| presentation                  | 같은 컨텍스트 application·presentation, shared 커널 + shared/presentation, 다른 컨텍스트 `index.ts`                                              |
| `<ctx>.module.ts`, `index.ts` | 자기 컨텍스트 전 계층 + 다른 컨텍스트 `index.ts`                                                                                                 |

- presentation은 domain을 직접 쓰지 않는다. 응답 DTO는 application 서비스가 만든다.
- `@kkiri/domain`(순수 규칙 패키지)과 `@kkiri/schema`(계약)는 모든 계층이 쓸 수 있는 공유 커널이다.

## 계층별 작성 규칙

**Domain**

- 애그리거트는 `private constructor` + `static restore(props)` + 행위 메서드 + `snapshot()`. 상태 변경은 메서드로만(`membership.approve(now, approvedCount, capacity)`, `goal.edit(edit, version, now)`).
- 규칙 위반은 `DomainError(code, 한국어 메시지)`. `code`는 `@kkiri/schema`의 `ErrorCode`, HTTP 상태는 `shared/presentation/problem.filter.ts`의 `STATUS`가 정한다.
- 현재 시각은 인자로 받는다. ID는 저장소(DB)가 만든다 — 새 엔티티 생성은 repository의 `create*`가 담당.
- Repository 포트는 `domain/*.repository.ts`(또는 `domain/repositories.ts`)의 `abstract class` — Nest DI 토큰으로 그대로 쓰인다.
- 웹·모바일과 공유해야 하는 순수 규칙은 `packages/domain`에 두고 엔티티가 감싼다(`Membership.can()` → `can()`, `StudySession.assertCheckInOpen()` → `canCheckIn()`).

**Application**

- 유스케이스 = 서비스 public 메서드 하나. 순서: 인가 → 엔티티 로드 → 도메인 메서드 → `uow.run(() => 저장)` → 커밋 후 부수효과(`RealtimeEvents`, `StudyCache`) → DTO 반환.
- 인가는 `StudyAccess.requireStudy`(스터디 단위) / `SessionAccess.requireSession`(세션 단위)로만. role을 직접 비교하지 않는다.
- 외부 의존은 `application/ports/`의 포트로: `StudyQueries`·`SessionQueries`·`ProfileQueries`(읽기 모델), `StudyCache`, `RealtimeEvents`, `QrTokens`, `PresenceStore`, `AuthSessionStore`, `GithubOAuth` 등.
- 엔티티 → DTO 변환은 application의 매퍼(`membership.mapper.ts`, `session/application/mappers.ts`).

**Infrastructure**

- Repository는 `PrismaDb.client`로 쿼리한다(활성 트랜잭션이 있으면 그 tx). `PrismaService`를 repository에서 직접 쓰지 않는다.
- Prisma row ↔ 엔티티 매핑은 repository 파일 안의 `to*` 함수. Prisma 에러는 여기서 `DomainError`로 바꾼다(`isUniqueViolation` → `ALREADY_CHECKED_IN`).
- 읽기 전용 화면 데이터는 `*Queries` 구현이 Prisma에서 바로 DTO를 만든다(애그리거트를 거치지 않는 읽기 모델).

**Presentation**

- 컨트롤러: `ZodPipe` 검증 → `@CurrentUser()` → 서비스 한 번 호출 → 반환. 분기·인가·DB 접근 금지.
- 게이트웨이: 핸드셰이크 인증, payload 검증, 소켓 룸 join/emit만. 판단은 `SessionRoomService`.
- `SocketIoRealtimeEvents`는 `RealtimeEvents` 포트의 구현이며 게이트웨이가 namespace를 넘겨준다.

**조립**

- 포트 → 구현 연결은 `<context>.module.ts`의 `{ provide: Port, useClass: Impl }`. 테스트에서 `overrideProvider(Port)`로 바꿀 수 있다.
- worker는 HTTP/소켓 없이 `SESSION_CORE_PROVIDERS`만 등록한다.

## 패턴 도입 기준 (과잉 추상화 방지)

- 새 쓰기 기능: 기존 애그리거트에 메서드를 추가한다. 불변식이 없는 단순 필드 변경은 repository `save`로 충분하다 — 별도 Value Object 클래스를 만들지 않는다.
- 새 애그리거트는 자체 생명주기와 불변식이 있을 때만(현재: Study, Membership, StudySession, Goal, Recurrence).
- 읽기 전용 목록·상세는 `*Queries` 포트에 메서드를 추가한다. 읽기 때문에 repository·엔티티를 늘리지 않는다.
- 포트는 실제로 바뀔 수 있는 외부 의존(DB, Redis, 큐, HTTP, 소켓)에만. 순수 계산을 포트로 감싸지 않는다.
- Domain Event 버스·CQRS 분리 저장소·이벤트 소싱은 도입하지 않는다. 커밋 후 부수효과는 서비스에서 순서대로 호출한다.

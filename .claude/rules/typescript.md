---
paths:
  - '**/*.ts'
  - '**/*.tsx'
---

# TypeScript 규칙

tsconfig 프리셋은 `packages/config/tsconfig/base.json`(`strict`, `noUncheckedIndexedAccess`, `noImplicitOverride`), ESLint는 `packages/config/eslint/index.js`의 `base`. 아래 중 린트가 잡는 것은 표시했다.

## 타입의 출처

- API 입출력·에러 코드 타입은 `@kkiri/schema`에서만 가져온다. 스키마와 타입은 같은 이름으로 내보낸다: `export const Problem = z.object(...)` + `export type Problem = z.infer<typeof Problem>`. 응답 형태를 앱에서 손으로 다시 선언하지 않는다.
- 유니온 상수는 `z.enum([...])`(계약) 또는 `as const` 배열/객체로 만든다. TS `enum`은 쓰지 않는다.
- Prisma 생성 타입(`src/generated`)은 API `infrastructure` 밖으로 내보내지 않는다. 도메인/응답 타입으로 매핑한다.

## 경계에서 검증, 안에서는 믿는다

- 외부 입력(요청 바디·쿼리, 소켓 페이로드, env, `localStorage`, URL 파라미터, 외부 API 응답)은 Zod로 파싱한 뒤에만 쓴다. 실패를 다룰 땐 `safeParse`, 실패가 곧 버그면 `parse`.
- 파싱을 통과한 값을 안쪽에서 다시 검사하거나 `?.`로 방어하지 않는다.
- env는 한 곳에서만 읽는다: API는 `@kkiri/config`의 `parseEnv`, 웹은 `src/shared/config/env.ts`(Next가 인라인하도록 `process.env.NEXT_PUBLIC_X` 리터럴 접근). 그 밖에서 `process.env.X`를 새로 읽지 않는다.

## 금지·제한

| 패턴                    | 대신                                                                                                 |
| ----------------------- | ---------------------------------------------------------------------------------------------------- |
| `any` (린트 오류)       | `unknown` + Zod/타입 가드                                                                            |
| `as unknown as T`       | 테스트 더블, 라이브러리 타입 불일치에만. 이유를 한 줄 주석으로 남긴다                                |
| `x!` non-null 단언      | 좁히기(`if (!x) throw ...`) 또는 타입을 바로잡기. 인덱스 접근은 `noUncheckedIndexedAccess` 대로 처리 |
| `@ts-ignore`            | 쓰지 않는다. 불가피하면 `@ts-expect-error 이유`                                                      |
| `console.*` (린트 오류) | API는 Nest `Logger`, 웹은 제거                                                                       |
| `// TODO` (린트 오류)   | 이슈 링크와 함께 `// see #123` 형태로                                                                |
| `export default`        | named export. 예외: Next가 요구하는 라우트 파일(`page`, `layout`, `error` 등)·설정 파일              |

## 선언 스타일

- 객체 형태는 `type`을 기본으로 쓴다. `interface`는 구현/확장을 전제한 계약(`Clock`, `AuthUser`)에만.
- API의 포트(의존성 역전)는 `abstract class`로 선언한다 — Nest DI 토큰을 겸한다(`UnitOfWork`, `IdempotencyStore`).
- 타입만 쓰는 import는 `import type`.
- 리터럴이 타입을 만족하는지만 확인할 땐 `satisfies`(넓히지 않음), 주석 대신 타입으로 의도를 드러낸다.
- 컴포넌트 props는 HTML 속성을 확장해 받는다: `HTMLAttributes<HTMLDivElement> & { tone?: Tone }` (`shared/ui/primitives.tsx` 참고).
- 미사용 변수·인자는 `_` 접두사로 표시한다(린트 허용 패턴).

## 에러

- 도메인 실패는 `DomainError(code: ErrorCode)`를 던진다. HTTP 상태는 프레젠테이션 계층(`problem.filter.ts`)이 정한다. 문자열 메시지로 분기하지 않고 `code`로 분기한다.
- 클라이언트는 `@kkiri/api-client`의 `ApiError.code`로 분기한다.
- 새 실패 사유는 `packages/schema/src/common.ts`의 `ErrorCode`에 추가한다(계약 변경 — `packages.md` 순서를 따른다).
- `catch (e)`의 `e`는 `unknown`이다. `instanceof`로 좁힌 뒤 쓴다. 삼키지 않는다.

## 순수성

- `@kkiri/domain`과 API `domain/`은 현재 시각·난수를 직접 읽지 않는다. 시각은 인자나 `Clock`으로 받는다.

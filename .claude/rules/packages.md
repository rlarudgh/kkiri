---
paths:
  - 'packages/**'
---

# 공용 패키지

| 패키지              | 역할                                                        | 의존 가능                                            |
| ------------------- | ----------------------------------------------------------- | ---------------------------------------------------- |
| `@kkiri/schema`     | Zod 스키마 + 추론 타입. API 입출력·에러 코드의 단일 출처    | zod                                                  |
| `@kkiri/domain`     | 순수 비즈니스 규칙(권한, 체크인 윈도우, 스트릭, 반복, 회고) | schema                                               |
| `@kkiri/realtime`   | Socket.IO 이벤트 맵·룸 이름·주기 상수                       | schema                                               |
| `@kkiri/api-client` | fetch 클라이언트, `queryKeys`, 목표 보드 병합(`applySync`)  | schema, realtime; `react/`만 `@tanstack/react-query` |
| `@kkiri/config`     | tsconfig 프리셋, ESLint 프리셋(base, fsd), env 파서         | —                                                    |
| `@kkiri/ui`         | 디자인 토큰(`theme.css`)·UI 원시 컴포넌트, 웹·콘솔 공용     | `react`(peer)                                        |

- 패키지는 React·Nest·Prisma·Next에 의존하지 않는다(예외: `api-client/src/react`의 훅과 `@kkiri/ui`, 둘 다 React peer dependency. Next에는 의존하지 않는다).
- 빌드 없이 `exports` → `src/index.ts`로 TS 소스를 직접 내보낸다. 웹은 `transpilePackages`, API는 tsup `noExternal`로 묶는다. dist를 만들지 않는다.
- 플랫폼 의존(baseUrl, 인증 헤더, 저장소)은 인자/어댑터로 주입받는다 — 웹과 이후 모바일 앱이 같은 코드를 쓴다.

## 계약 변경 순서

`@kkiri/schema`나 `@kkiri/realtime`을 바꾸면 소비처가 여러 곳이다. 이 순서로 갱신한다.

1. schema/realtime 수정 + `schema.test.ts` 등 단위 테스트.
2. API: 해당 컨텍스트의 DTO 매퍼·`*Queries` 구현, 서비스, 컨트롤러/게이트웨이, `test/*.e2e.test.ts`.
3. `api-client`: 메서드, `queryKeys`, `board.ts`/`realtime.ts` 병합 로직과 테스트.
4. 웹 소비처.

- 필드 삭제·이름 변경은 하위 호환을 깨므로 추가 → 이전 → 제거 단계로 나눈다(모바일 앱은 구버전이 남는다).
- 변경 후 `contract-checker` 에이전트로 누락된 소비처를 확인한다.

## domain 규칙

- 모든 함수는 결정적이어야 한다: 현재 시각·timezone은 인자로 받는다.
- 커버리지 100% 유지(`pnpm --filter @kkiri/domain test`가 coverage를 출력). 타임존 경계(자정, DST)를 테스트한다.

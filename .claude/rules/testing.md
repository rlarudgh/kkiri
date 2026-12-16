---
paths:
  - '**/*.test.ts'
  - '**/*.test.tsx'
  - 'apps/api/test/**'
  - 'apps/web/test/**'
---

# 테스트

모든 패키지가 Vitest 4. 실행은 `pnpm --filter <패키지> test`, 단일 파일은 `pnpm --filter <패키지> exec vitest run <경로> -t "<이름>"`.

| 위치                  | 종류                                            | 위치 규칙                     |
| --------------------- | ----------------------------------------------- | ----------------------------- |
| `packages/domain`     | 순수 함수 단위 테스트, 커버리지 100%            | 소스 옆 `*.test.ts`           |
| `packages/schema`     | 스키마 경계값                                   | `src/schema.test.ts`          |
| `packages/api-client` | 클라이언트·보드 병합·실시간 처리                | 소스 옆, `test-utils.ts` 사용 |
| `apps/api`            | 통합(e2e) — 실제 Postgres·Redis + Nest 앱       | `test/*.e2e.test.ts`          |
| `apps/api`            | 애그리거트·도메인 규칙 단위 테스트(I/O 없음)    | `modules/*/domain/*.test.ts`  |
| `apps/web`            | 순수 로직(proxy 규칙, revalidate, 포맷, 히트맵) | `test/*.test.ts`, jsdom       |

## API 통합 테스트

- `test/app.ts`의 테스트 앱을 쓴다: `t.login(name)`(dev-login으로 사용자·인증 헤더 생성), `t.http()`(supertest), 테이블 초기화, `FakeClock`.
- 포트 구현을 테스트에서 꺼낼 때는 포트 토큰으로: `t.app.get(QrTokens)`, `vi.spyOn(t.app.get(GithubOAuth), 'fetchProfile')`.
- 공통 준비는 `test/fixtures.ts`(`sessionFixture`: 운영자·승인 멤버·외부인·세션 1개, `addGoal`)를 재사용한다. 새 시나리오가 여러 파일에서 필요하면 여기에 추가한다.
- 파일들은 순차 실행된다(`fileParallelism: false`) — 같은 DB를 공유하므로 각 테스트가 필요한 데이터를 스스로 만든다.
- 시간 의존 로직은 `FakeClock`의 `set`/`advance`로 제어한다. `sleep`/`setTimeout` 대기로 시간을 흘려보내지 않는다.
- 실시간은 `realtime.e2e.test.ts` 패턴(socket.io-client로 실제 연결, 이벤트를 Promise로 기다림)을 따른다.
- 성공 경로와 함께 인가 실패(외부인 403, 비로그인 401)와 검증 실패(400)를 확인한다. 인증·멤버십·체크인은 핵심 경로라 분기를 빠짐없이 다룬다.
- 목(mock)은 외부 시스템(GitHub OAuth, 웹 revalidate 호출)에만. DB·Redis는 목으로 바꾸지 않는다.

## 공통

- 신규 코드 커버리지 80% 이상, 인증·데이터 무결성 경로는 100%.
- 실패하는 테스트를 커밋하지 않는다. 고칠 수 없으면 skip하지 말고 사용자에게 알린다.

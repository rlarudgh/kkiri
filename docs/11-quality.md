# 11. 품질: 테스트, CI, 성능 측정

## 테스트 전략

| 층          | 도구                                                   | 대상                                                               | 커버리지 목표                            |
| ----------- | ------------------------------------------------------ | ------------------------------------------------------------------ | ---------------------------------------- |
| 단위        | Vitest                                                 | `packages/domain`, `packages/schema`, `api-client`의 병합·SSE 파서 | domain 100%, 그 외 80%                   |
| API 통합    | Vitest + Testcontainers + supertest / socket.io-client | Nest 앱 전체를 실제 Postgres·Redis로 띄워 HTTP·소켓 호출           | 인증·멤버십·체크인·AI 키 100%, 그 외 80% |
| 웹 컴포넌트 | Vitest + Testing Library                               | features·widgets의 상호작용(낙관적 업데이트 롤백 등)               | 80%                                      |
| E2E (웹)    | Playwright                                             | 핵심 흐름 시나리오                                                 | 시나리오 기준                            |
| E2E (앱)    | Maestro                                                | 로그인 → 세션 룸 → 목표 체크 1개 흐름                              | 시나리오 기준                            |
| 부하        | k6                                                     | 소켓 반영 지연, 탐색 API                                           | 수치 목표                                |

### 단위 테스트 필수 케이스

`nextStreak` (타임존 경계):

| 케이스                                          | 기대                  |
| ----------------------------------------------- | --------------------- |
| 어제 활동, 오늘 체크인                          | current + 1           |
| 오늘 이미 활동                                  | 유지                  |
| 이틀 전 활동                                    | 1로 리셋              |
| 첫 활동                                         | 1                     |
| `Asia/Seoul` 23:59 체크인 → 다음날 00:01 체크인 | +1 (날짜 다름)        |
| UTC로는 같은 날, 사용자 tz로는 다른 날          | tz 기준 판정          |
| `America/New_York` DST 시작일(하루 23시간) 전후 | 날짜 계산 정상        |
| 사용자가 tz를 바꾼 직후                         | 새 tz 기준, 감소 없음 |
| `longest` 갱신                                  | max 유지              |

그 밖에 `canCheckIn` 경계(시작 10분 전 정각, 종료 정각), `safeNextPath` 공격 문자열, `applyChange`(stale·gap·applied), 반복 일정 materialize(DST, `until`), 커서 인코딩 왕복.

### API 통합 테스트

- `apps/api/test/setup.ts`: Testcontainers로 Postgres·Redis를 한 번 띄우고, 테스트 파일마다 스키마를 초기화(`prisma migrate reset` 대신 `TRUNCATE ... CASCADE`로 빠르게).
- 인증은 테스트 헬퍼 `loginAs(user)`가 Redis에 세션을 직접 만들어 쿠키·Bearer를 돌려준다(GitHub 호출 없음). OAuth 콜백 자체는 GitHub API를 msw로 목킹해 따로 테스트.
- 소켓 테스트: 클라이언트 2개를 연결해 A의 REST 변경이 B에 `goal:changed`로 오는지, 재연결 delta가 맞는지, 비멤버 join이 거부되는지.
- 응답 본문은 `@kkiri/schema`의 응답 스키마로 `parse`해 계약 위반을 잡는다.

### E2E 시나리오 (Playwright)

1. **모집 → 신청 → 승인**: 비로그인으로 상세 진입 → 신청 → (테스트 로그인) → 신청 완료 → 운영자 컨텍스트에서 승인.
2. **세션 룸 실시간**: 브라우저 컨텍스트 2개(멤버 A, B)로 같은 세션 룸 → A가 목표 추가·완료 → B 화면에 1초 안에 표시.
3. **재연결**: B를 `context.setOffline(true)` → A가 변경 3건 → B 온라인 복귀 → 3건 반영 확인.
4. **체크인 창**: 시간을 고정(`page.clock`)해 창 밖에서는 버튼 비활성, 창 안에서 체크인 후 스트릭 표시.
5. **회고 폴백**: AI 키 없는 사용자 → 템플릿 초안 표시 → 저장.

E2E는 staging과 같은 구성을 docker compose로 띄운 환경(API·워커·Postgres·Redis + `next start`)에서 돈다. GitHub 로그인은 테스트 전용 `/auth/test-login`(NODE_ENV=test에서만 등록)으로 우회한다.

## CI (GitHub Actions)

```mermaid
flowchart LR
  pr[PR / push] --> setup[pnpm install<br/>turbo cache]
  setup --> check["lint · typecheck · unit<br/>(turbo --affected)"]
  setup --> integ["API 통합<br/>(Testcontainers)"]
  check --> e2e["Playwright E2E<br/>(docker compose)"]
  integ --> e2e
  check --> perf["Lighthouse CI<br/>번들 크기 비교"]
  e2e --> gate{develop/main?}
  perf --> gate
  gate -- develop --> deployStg[staging 배포]
  gate -- main --> deployProd[production 배포<br/>+ 마이그레이션]
```

| 워크플로         | 트리거                    | 내용                                                                      |
| ---------------- | ------------------------- | ------------------------------------------------------------------------- |
| `ci.yml`         | 모든 PR, push             | lint, typecheck, 단위, 통합. 실패 시 머지 차단                            |
| `e2e.yml`        | `develop`·`main` 대상 PR  | Playwright, 실패 시 trace·영상 아티팩트 업로드                            |
| `perf.yml`       | `apps/web` 변경 PR        | Lighthouse CI(3회 중앙값), 번들 크기 이전 대비 +5% 초과 시 PR 코멘트 경고 |
| `deploy-api.yml` | `develop`, `main` push    | 이미지 빌드 → 마이그레이션 → 배포(12-infra-ops)                           |
| `mobile.yml`     | `apps/mobile` 변경 `main` | fingerprint 변화 없으면 `eas update`, 있으면 빌드 필요 알림               |

- 브랜치 보호: `main`, `develop`은 CI 통과 + 리뷰 1건(혼자 개발이라 self-review 체크리스트로 대체 가능) 필수.
- Turborepo 원격 캐시를 CI에서 사용. 측정: 캐시 적용 전후 CI 소요 시간을 README에 기록.

## 성능 측정

### 실시간 반영 지연 (목표 p95 ≤ 200ms)

- k6 `k6/experimental/websockets`로 Socket.IO 프로토콜을 직접 다루기보다, Node 기반 부하 스크립트(`tools/load/socket-load.ts`, socket.io-client 다수 생성)를 쓴다. Socket.IO 핸드셰이크·이벤트 인코딩을 그대로 재현하기 쉽다.
- 시나리오: 세션 200개 × 각 10명 = 2,000 연결. 각 세션에서 2초마다 한 명이 목표 토글(REST).
- 측정: REST 요청 시작 → 같은 세션 다른 9명 수신까지(엔드투엔드), 서버 emit → 수신(06-realtime 측정과 동일 정의) 두 가지.
- API 인스턴스 1대 / 2대(Redis adapter)로 각각 측정해 수평 확장 효과를 기록.

### 재연결 전송량 (delta vs snapshot)

목표 30개 세션에서 끊긴 동안 변경 3건이 생긴 경우, `room:join` ack 바이트 수를 delta와 snapshot으로 비교한다. 이력서 수치("재연결 전송량 X% 절감")의 근거.

### 탐색 API (목표 p95 ≤ 100ms)

- 시드 1만 건(04-data-model), k6 HTTP로 태그·지역 필터 조합 무작위 요청, 50 VU 2분.
- `EXPLAIN ANALYZE`로 GIN 인덱스·커서 인덱스 사용 여부를 확인해 README에 첨부. offset 방식과 깊은 페이지(500페이지) 비교.

### 체크인 API (스트릭 O(1))

- 활동 기록 1년치가 있는 사용자 기준으로 증분 갱신 vs 전체 스캔 구현을 벤치마크(전체 스캔 버전은 비교용으로만 브랜치에 남김).

### 웹

- Lighthouse CI(공개 페이지 3개), Vercel Speed Insights(실사용 LCP·INP).
- 상세 페이지 TTFB: 캐시 적중 vs `'use cache'` 제거한 SSR 버전을 같은 지역에서 각 100회 측정.

## 결과 기록

측정 결과는 `docs/benchmarks/YYYY-MM-DD-<주제>.md`에 환경(인스턴스 사양, 데이터 규모), 명령, 원시 수치, 결론 순으로 남기고 README 상단 표에 요약한다.

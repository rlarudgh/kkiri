# kkiri 개발 설계 문서

`requirement.md`(기획서)를 구현 가능한 수준으로 구체화한 설계 문서 모음이다. 기획서가 "무엇을, 왜"를 다룬다면 이 문서들은 "어떻게"를 다룬다. 구현하면서 결정이 바뀌면 해당 문서와 ADR을 같은 PR에서 고친다.

## 문서 목록

시작은 [개발자 가이드](development.md)(로컬 실행·기능 추가·PR 절차), 진행 상황과 할 일은 [진행 현황과 백로그](project-status.md).

| 문서                                  | 내용                                                                   |
| ------------------------------------- | ---------------------------------------------------------------------- |
| [01-architecture](01-architecture.md) | 시스템 구성, 주요 시퀀스 다이어그램, 기획서 불일치 정리                |
| [02-monorepo](02-monorepo.md)         | 패키지 경계·의존 방향, Turborepo 파이프라인, 버전 고정, FSD            |
| [03-auth](03-auth.md)                 | GitHub OAuth(웹·앱), 서버 세션, CSRF, 소켓 인증                        |
| [04-data-model](04-data-model.md)     | Prisma 스키마 초안, 인덱스, 반복 일정, 삭제 정책                       |
| [05-api](05-api.md)                   | REST 엔드포인트, 검증, 에러 포맷, 페이지네이션, rate limit             |
| [06-realtime](06-realtime.md)         | 소켓 이벤트 계약, version·delta sync, presence, 공유 타이머            |
| [07-web](07-web.md)                   | 라우트별 렌더링·캐시, proxy, Query hydration, SEO                      |
| [08-mobile](08-mobile.md)             | 웹뷰 셸(1차), 네이티브 설계·푸시·딥링크·EAS(2차 참고)                  |
| [09-jobs](09-jobs.md)                 | BullMQ 큐, 멱등성, 재시도, 푸시 영수증                                 |
| [10-ai-retro](10-ai-retro.md)         | 사용자 개인 키(BYOK) 기반 AI 회고, 스트리밍, 폴백                      |
| [11-quality](11-quality.md)           | 테스트 전략, CI, 성능 측정                                             |
| [12-infra-ops](12-infra-ops.md)       | 환경, 환경변수, 배포·마이그레이션, 관측성, 보안 체크리스트             |
| [adr/](adr/)                          | 아키텍처 결정 기록                                                     |
| [research/](research/)                | 검토 기록: [Rust 재작성 성능·용량 추정](research/rust-api-estimate.md) |

## ADR

| 번호                                         | 제목                                  | 상태 |
| -------------------------------------------- | ------------------------------------- | ---- |
| [0001](adr/0001-auth-server-session.md)      | 서버 세션 + 앱용 opaque 토큰          | 채택 |
| [0002](adr/0002-rest-write-socket-fanout.md) | 쓰기는 REST, 전파는 소켓              | 채택 |
| [0003](adr/0003-ai-byok.md)                  | AI 회고는 사용자 개인 키(BYOK)로 호출 | 채택 |
| [0004](adr/0004-api-hosting.md)              | API·DB·Redis 호스팅                   | 보류 |
| [0005](adr/0005-admin-app.md)                | 관리자 콘솔을 별도 앱으로 분리        | 채택 |
| [0006](adr/0006-webview-app.md)              | 앱 1차는 웹뷰 셸로 시작               | 채택 |

## 용어집

| 용어         | 뜻                                                                                       |
| ------------ | ---------------------------------------------------------------------------------------- |
| Study        | 스터디(모각코 모임) 자체. 공개 모집 페이지를 가진다                                      |
| StudySession | 스터디의 한 회차(예: 12/20 20:00~22:00). 기획서의 "세션". 코드에서는 항상 이 이름을 쓴다 |
| AuthSession  | 로그인 상태. Redis에만 저장한다. DB 모델이 아니다                                        |
| Membership   | User–Study 연결. 신청(pending)부터 승인·거절·탈퇴까지 상태를 가진다                      |
| Goal         | StudySession 안에서 한 사람이 등록한 오늘의 목표                                         |
| version      | StudySession별로 단조 증가하는 목표 변경 번호. 순서 보장과 delta sync의 기준             |
| delta sync   | 재연결 시 마지막으로 받은 version 이후의 변경분만 받는 것                                |
| presence     | 지금 세션 룸에 접속해 있는 멤버 목록                                                     |
| BYOK         | Bring Your Own Key. 사용자가 본인 LLM API 키를 등록해 AI 기능을 쓰는 방식                |

## 기획서 체크리스트 추적표

MVP·v1 체크리스트의 각 항목이 어느 설계 문서에서 다뤄지는지 나타낸다.

| 체크리스트 항목                           | 설계 문서                                  |
| ----------------------------------------- | ------------------------------------------ |
| 모노레포 생성, 공통 설정, FSD 경계 린트   | 02-monorepo                                |
| GitHub Actions CI                         | 11-quality                                 |
| Prisma 스키마, 마이그레이션, 시드         | 04-data-model, 12-infra-ops                |
| GitHub OAuth + 세션 쿠키                  | 03-auth, ADR-0001                          |
| proxy.ts 로그인 가드                      | 07-web, 03-auth                            |
| 스터디 개설·수정 API, Zod 스키마          | 05-api, 02-monorepo                        |
| 스터디 상세 ISR, on-demand 재검증         | 07-web, 05-api, 09-jobs                    |
| 스터디 탐색 SSR + 커서 + GIN              | 07-web, 05-api, 04-data-model              |
| 신청·승인, 관리 화면                      | 05-api, 04-data-model                      |
| 세션 일정(반복), 체크인 unique            | 04-data-model, 09-jobs, 05-api             |
| WebSocket Gateway, version + delta sync   | 06-realtime, ADR-0002                      |
| 낙관적 업데이트와 롤백                    | 06-realtime, 07-web                        |
| Expo 앱 로그인·대시보드·세션 룸·체크인    | 08-mobile, 03-auth                         |
| SecureStore, AppState 재연결              | 08-mobile, 06-realtime                     |
| 푸시 토큰, 30분 전 알림                   | 08-mobile, 09-jobs                         |
| 딥링크, Universal/App Links               | 08-mobile, 07-web                          |
| presence, 공유 타이머                     | 06-realtime                                |
| 스트릭 O(1), 잔디                         | 04-data-model, 01-architecture, 11-quality |
| AI 회고(SSE, 한도, 캐시, 폴백)            | 10-ai-retro, ADR-0003                      |
| 소켓 부하 테스트, Lighthouse, E2E, Sentry | 11-quality, 12-infra-ops                   |

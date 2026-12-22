# API를 Rust로 다시 짠다면: 성능·용량 비교

- 날짜: 2026-12-22
- 결론: **지금은 하지 않는다.** 메모리·이미지 크기는 크게 줄지만, 현재 규모에서 처리량은 병목이 아니고 다시 짜는 비용(수개월, 공유 계약 붕괴)이 훨씬 크다.

## 측정 환경과 방법

- 기기: Apple M1, 8코어. Postgres 14, Redis가 같은 기기에서 실행.
- 대상: `apps/api` 프로덕션 빌드(`pnpm build` → `node dist/main.js`, 포트 4100).
- 부하: Node 스크립트로 동시 50개 요청을 8초 동안 반복(아래 [재현](#재현)).
  - IP별 rate limit(`RateLimitGuard`)에 막히지 않게 요청마다 임의의 `X-Forwarded-For`를 붙였다(`trust proxy 1`). 실제 운영의 프록시 구성과는 수치가 다를 수 있다.
  - 부하 생성기가 같은 기기에서 돌아서(CPU 약 40%) 절대값은 낮게 나올 수 있다. 비교의 기준점으로만 본다.
- Rust 수치는 같은 구조(axum + sqlx + Redis + socketioxide)를 가정한 **추정치**다. 구현해서 잰 값이 아니다.

## 현재 서버 측정값 (NestJS 11 + Prisma 7)

| 항목                                      | 값                                                                   |
| ----------------------------------------- | -------------------------------------------------------------------- |
| 유휴 메모리(RSS)                          | 236MB                                                                |
| 부하 후 메모리                            | 293MB                                                                |
| `GET /health/live` (DB 없음)              | 15,400 rps, p50 2.8ms, p99 8.7ms                                     |
| `GET /v1/studies` (DB + Redis rate limit) | 2,000~2,500 rps, p50 19ms, p99 31~86ms                               |
| 부하 중 CPU                               | API 프로세스 **100%(단일 스레드 포화)**, Postgres 약 1코어, Redis 8% |
| 빌드 결과물 / `node_modules`              | 1.7MB / 610MB(개발 의존성 포함)                                      |

병목은 DB가 아니라 Node의 단일 스레드다. Postgres에 여유가 있으므로 API 쪽 효율이 오르면 처리량도 실제로 오른다.

## Rust로 바꿨을 때 (추정)

| 항목                   | Node (측정)                      | Rust (추정)                                    | 차이         |
| ---------------------- | -------------------------------- | ---------------------------------------------- | ------------ |
| 유휴 메모리            | 236MB                            | 15~30MB                                        | 약 10배 감소 |
| 부하 중 메모리         | 293MB                            | 40~80MB                                        | 4~7배 감소   |
| DB 쓰는 API 처리량     | ~2,500 rps (1코어 포화)          | 1만~1.5만 rps (멀티코어, 이후 Postgres가 병목) | 4~6배        |
| 같은 부하에서 p50 지연 | 19ms                             | 3~5ms                                          | 대기열 감소  |
| 시작 시간              | 1~2초 (Nest DI 초기화)           | 0.1초 미만                                     |              |
| 배포 이미지            | 250~400MB (node 이미지 + 의존성) | 20~40MB (단일 바이너리)                        | 약 10배 감소 |

같은 코어 수로 공정하게 비교하면 차이는 줄어든다. Node도 인스턴스를 2~4개 띄우면 처리량이 거의 비례해서 늘기 때문이다. 코어당 효율은 대략 4~8배 차이이고, 실제로 크게 체감되는 건 **메모리**다.

## kkiri 규모에서의 의미

- **처리량**: 활성 사용자 한 명이 10초에 요청 1번을 보낸다고 하면, 지금 Node 1코어(2,500 rps)로 동시 활성 사용자 약 2만 명을 감당한다. 모각코 서비스에는 충분히 남는다.
- **실시간**: 세션 룸 이벤트는 룸당 분당 몇 건 수준이라 소켓 처리량은 문제가 되지 않는다.
- **비용 차이는 메모리에서 난다**: Node는 부하 시 290MB를 넘어 512MB 인스턴스가 필요하고, Rust는 256MB 이하로 충분하다. API와 워커 두 개 기준으로 호스팅비가 월 몇 달러 차이 나는 정도다(호스팅은 ADR-0004에서 미정).

## 다시 짜는 비용

- API 코드 약 3.5만 줄(TS, 테스트 제외)을 옮겨야 한다.
- `@kkiri/schema`(Zod 계약)와 `@kkiri/domain`(공용 규칙)을 서버와 웹이 함께 쓰는 구조가 깨진다. OpenAPI 코드 생성(예: utoipa → TS 타입)이나 규칙 중복 관리가 필요해진다.
- 라이브러리 대체:

  | 현재      | Rust 후보    | 비고                                   |
  | --------- | ------------ | -------------------------------------- |
  | Prisma    | sqlx         | 마이그레이션 도구도 바뀜               |
  | BullMQ    | apalis 등    | BullMQ와 호환되지 않음                 |
  | Socket.IO | socketioxide | 웹 클라이언트는 유지 가능, 성숙도 낮음 |
  | NestJS    | axum         | DI·가드·파이프를 직접 구성             |

- e2e 테스트 108개도 다시 써야 한다.
- 1인 개발 기준 수개월.

## 성능이 문제가 되면 먼저 할 일

1. Node 인스턴스를 2개 이상으로 늘린다(처리량이 거의 선형으로 증가).
2. Nest HTTP 어댑터를 Express에서 Fastify로 바꾼다(단순 라우트 기준 1.5~2배).
3. 자주 읽는 API에 Redis 캐시를 둔다.
4. 그래도 특정 부분이 병목이면 그 부분만 Rust 서비스로 분리한다.

재검토 조건: 단일 인스턴스 CPU가 상시 70%를 넘거나, 메모리 때문에 호스팅 등급을 올려야 할 때 이 문서의 수치를 다시 잰다.

## 재현

```bash
pnpm --filter @kkiri/api build
cd apps/api && PORT=4100 node --env-file-if-exists=.env dist/main.js &
node bench.mjs http://localhost:4100/health/live 8 50
node bench.mjs http://localhost:4100/v1/studies 8 50
ps -o rss= -p $(lsof -ti tcp:4100 -sTCP:LISTEN)   # 메모리(KB)
```

```js
// bench.mjs — 사용법: node bench.mjs <url> [초=8] [동시성=50]
const [url, secs = '8', conc = '50'] = process.argv.slice(2);
const end = Date.now() + Number(secs) * 1000;
const lat = [];
let ok = 0;
let bad = 0;
const rand = () => (Math.random() * 255) | 0;
async function worker() {
  while (Date.now() < end) {
    const t = performance.now();
    // IP별 rate limit을 피하려고 요청마다 다른 클라이언트 IP로 보낸다.
    const ip = `10.${rand()}.${rand()}.${rand()}`;
    const r = await fetch(url, { headers: { 'x-forwarded-for': ip } }).catch(() => null);
    if (r) await r.arrayBuffer();
    lat.push(performance.now() - t);
    r?.ok ? ok++ : bad++;
  }
}
await Promise.all(Array.from({ length: Number(conc) }, worker));
lat.sort((a, b) => a - b);
const p = (q) => lat[Math.floor(lat.length * q)].toFixed(1);
console.log(
  `rps=${(ok / Number(secs)).toFixed(0)} ok=${ok} bad=${bad} p50=${p(0.5)}ms p99=${p(0.99)}ms`,
);
```

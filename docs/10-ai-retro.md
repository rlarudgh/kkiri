# 10. AI 회고 요약 (사용자 개인 키, BYOK)

결정 배경은 [ADR-0003](adr/0003-ai-byok.md). 요약: 서비스는 LLM 비용을 부담하지 않는다. AI 회고는 사용자가 **본인 API 키**를 등록했을 때만 켜지는 선택 기능이고, 키가 없으면 템플릿 회고를 제공한다. 핵심 흐름(모집 → 참여 → 목표 → 체크인)은 AI와 무관하게 동작한다.

## 사용자 흐름

1. 세션이 끝나면 회고 화면(웹 `/app/sessions/[id]/retro`, 앱 `sessions/[id]/retro`)에 들어간다.
2. 키가 없으면 템플릿 초안이 바로 채워지고, "내 API 키를 등록하면 AI가 초안을 써 줍니다" 안내가 보인다.
3. 키가 있으면 "AI 초안 만들기"를 누르고, 초안이 글자 단위로 스트리밍된다.
4. 사용자가 초안을 고쳐 저장한다(`PUT /sessions/:id/retro`).

## 지원 provider와 어댑터

```ts
// apps/api/src/ai/llm-provider.ts
export interface RetroInput {
  studyTitle: string;
  sessionDate: string; // user's local date
  durationMin: number;
  checkedInAt: string | null;
  goals: { content: string; done: boolean }[]; // the requesting user's goals only
  locale: 'ko' | 'en';
}

export interface LlmProvider {
  readonly id: 'anthropic' | 'openai';
  /** Cheap call to confirm the key works and the model is allowed. */
  validateKey(
    apiKey: string,
    model: string,
    signal: AbortSignal,
  ): Promise<
    { ok: true } | { ok: false; reason: 'unauthorized' | 'model_unavailable' | 'network' }
  >;
  /** Streams the draft text. Throws LlmError with a normalized reason. */
  stream(
    input: RetroInput,
    opts: { apiKey: string; model: string; signal: AbortSignal },
  ): AsyncIterable<string>;
}
```

- 초기 구현: `AnthropicProvider`(`@anthropic-ai/sdk`), `OpenAiProvider`(`openai`). provider 추가는 어댑터 하나 추가로 끝난다.
- 허용 모델 목록은 서버 설정(`apps/api/src/ai/models.ts`)에서 provider별로 관리하고 `GET /ai/models`로 클라이언트에 내려준다. 요약 작업이라 각 provider의 저가·고속 모델을 기본값으로 둔다. 모델 ID는 구현 시점의 provider 문서에서 확인해 넣는다.
- provider 에러는 `LlmError{reason: "unauthorized" | "rate_limited" | "timeout" | "provider_error" | "content_filtered"}`로 정규화한다.

## 키 저장

### 등록

`PUT /me/ai-credentials/:provider {apiKey, model}`

1. 형식 검사(길이 20~300, 공백 제거). provider별 접두사 검사는 경고만(형식이 바뀔 수 있음).
2. `validateKey`(타임아웃 10초). 실패 시 저장하지 않고 `AI_KEY_INVALID`.
3. 암호화 후 upsert. 응답은 `{provider, model, keyLast4, status: "active", lastValidatedAt}`. **키 원문은 어떤 응답에도 다시 나오지 않는다.**

### 암호화 (봉투 암호화)

```
마스터 키 (AI_KEY_ENCRYPTION_KEYS 중 활성 버전, 32바이트, 시크릿 저장소)
   └─ 감쌈 → 데이터 키 (사용자 키마다 새로 생성, 32바이트)
                 └─ AES-256-GCM 암호화 → 사용자 API 키
```

```ts
// apps/api/src/ai/credential-crypto.ts
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

export interface SealedKey {
  encryptedKey: Buffer;
  keyIv: Buffer;
  keyAuthTag: Buffer;
  wrappedDataKey: Buffer;
  masterKeyVersion: number;
}

/** Encrypts a user's API key with a fresh data key, then wraps the data key with the master key. */
export function seal(
  apiKey: string,
  master: { key: Buffer; version: number },
  aad: string,
): SealedKey {
  const dataKey = randomBytes(32);
  const keyIv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', dataKey, keyIv);
  c.setAAD(Buffer.from(aad)); // binds ciphertext to "userId:provider"
  const encryptedKey = Buffer.concat([c.update(apiKey, 'utf8'), c.final()]);
  const keyAuthTag = c.getAuthTag();

  const wrapIv = randomBytes(12);
  const w = createCipheriv('aes-256-gcm', master.key, wrapIv);
  const wrapped = Buffer.concat([w.update(dataKey), w.final()]);
  const wrappedDataKey = Buffer.concat([wrapIv, w.getAuthTag(), wrapped]); // iv(12) | tag(16) | ct(32)

  dataKey.fill(0);
  return { encryptedKey, keyIv, keyAuthTag, wrappedDataKey, masterKeyVersion: master.version };
}

/** Reverse of seal(); caller must drop the returned string as soon as the LLM call finishes. */
export function open(sealed: SealedKey, masters: Map<number, Buffer>, aad: string): string {
  /* ... */
}
```

- AAD(`userId:provider`)를 묶어서, DB에서 암호문을 다른 사용자 행으로 옮겨도 복호화가 실패하게 한다.
- 마스터 키 회전: 새 키를 `AI_KEY_ENCRYPTION_KEYS="2:<base64>,1:<base64>"`처럼 추가하고 기본 버전을 올린다. 재암호화 스크립트가 `wrappedDataKey`만 새 마스터 키로 다시 감싼다(사용자 키 본문은 그대로). 완료 후 구 버전 제거.
- 마스터 키가 없으면 API가 시작하지 않는다(env 파서에서 필수).

### 키가 새지 않게 하는 장치

| 위치        | 장치                                                                                              |
| ----------- | ------------------------------------------------------------------------------------------------- |
| 로그        | pino `redact: ["req.body.apiKey", "*.apiKey", "req.headers.authorization", "req.headers.cookie"]` |
| Sentry      | `beforeSend`에서 request body 제거, breadcrumb의 fetch 본문 제거                                  |
| 에러 메시지 | provider SDK 에러를 그대로 전달하지 않고 정규화된 reason만 반환                                   |
| 큐          | BullMQ 페이로드에 키를 넣지 않는다(AI 호출은 요청 안에서 동기 스트리밍)                           |
| 메모리      | 복호화한 키는 요청 스코프 변수에만, 캐시·싱글턴에 저장 금지                                       |
| 클라이언트  | 입력 필드 `secureTextEntry`/`type="password"`, 저장 후 입력값 즉시 초기화                         |
| 테스트      | 키 원문 문자열이 로그 출력·응답 본문·Sentry 이벤트에 없는지 검사하는 통합 테스트                  |

### 상태 관리

- 호출 중 provider가 `unauthorized`를 반환하면 `status = invalid`로 바꾸고 폴백 응답. 클라이언트는 설정 화면으로 유도하는 배너를 보여준다.
- `DELETE /me/ai-credentials/:provider`: 행 삭제(되돌릴 수 없음). 탈퇴 시 cascade 삭제.
- 한 사용자가 provider별로 키를 하나씩 등록할 수 있고, 회고에 쓸 기본 provider는 `/me` 설정(`aiDefaultProvider`)으로 고른다.

## 초안 생성 엔드포인트

`POST /sessions/:id/retro/draft` → `Content-Type: text/event-stream`

```
event: meta
data: {"kind":"ai","provider":"anthropic","model":"..."}

event: delta
data: {"text":"오늘은 "}

event: delta
data: {"text":"목표 4개 중 3개를 완료했어요."}

event: done
data: {"usage":{"inputTokens":312,"outputTokens":180},"cached":false}
```

폴백일 때:

```
event: meta
data: {"kind":"template","reason":"AI_KEY_MISSING"}

event: delta
data: {"text":"<템플릿 회고 전문>"}

event: done
data: {}
```

### 처리 순서

```mermaid
flowchart TD
  A[요청] --> B{세션 멤버이고 세션 ended?}
  B -- 아니오 --> X[403/422]
  B -- 예 --> C{rate limit 통과?}
  C -- 아니오 --> F1[폴백: RATE_LIMITED]
  C -- 예 --> D{기본 provider 키 active?}
  D -- 아니오 --> F2[폴백: AI_KEY_MISSING / AI_KEY_INVALID]
  D -- 예 --> E{캐시 적중?}
  E -- 예 --> G[캐시 본문을 delta로 전송, cached:true]
  E -- 아니오 --> H[키 복호화 → provider.stream, 15s 첫 토큰 타임아웃]
  H -- 성공 --> I[delta 전송, 완료 후 캐시 저장, AiUsage 기록]
  H -- 실패 --> F3[이미 보낸 텍스트가 없으면 폴백, 있으면 error 이벤트]
```

- 첫 토큰까지 15초, 전체 60초 타임아웃(`AbortSignal.timeout`). 클라이언트가 연결을 끊으면 `req.on("close")`로 provider 요청도 abort 한다(사용자 토큰 낭비 방지).
- 스트리밍 도중 실패하면 받은 부분까지 유지하고 `event: error {reason}`을 보낸다. 클라이언트는 "템플릿으로 바꾸기" 버튼을 보여준다.
- 응답 헤더: `Cache-Control: no-cache`, `X-Accel-Buffering: no`(프록시 버퍼링 방지), 15초마다 `: ping` 주석으로 연결 유지.

### 프롬프트

- `apps/api/src/ai/prompts/retro.v1.ts`에 버전과 함께 둔다(`PROMPT_VERSION = "retro.v1"`).
- 입력: 요청자 **본인의** 목표·완료 여부, 체크인 시각, 스터디 제목, 세션 길이. **다른 멤버의 목표·이름은 넣지 않는다**: 사용자 개인 키로 외부 provider에 나가는 데이터에 타인의 정보가 섞이지 않게 하기 위해서다.
- 목표 내용은 사용자 입력이므로 프롬프트에서 데이터 영역으로 구분해 넣는다(지시문과 분리, 길이 제한 200자 × 최대 20개, 전체 4,000자).
- 출력 형식: "잘한 점 / 아쉬운 점 / 다음 세션 목표 제안" 세 섹션, 600자 이내, 사용자 locale.

## 한도와 캐시

비용은 사용자가 내므로 서비스 측 비용 상한은 없다. 남는 위험은 남용(서버 리소스)과 사용자의 의도치 않은 과금이다.

| 장치        | 값                                                                                      |
| ----------- | --------------------------------------------------------------------------------------- |
| 분당 한도   | 사용자당 3회 (Redis 고정 윈도우)                                                        |
| 일일 한도   | 기본 30회, 사용자가 설정에서 1~100 사이로 조정(`aiDailyLimit`)                          |
| 동시 요청   | 사용자당 1개 (Redis `SET NX` 락, 끝나면 해제, TTL 70초)                                 |
| 캐시        | 키 `ai:retro:{sha256(userId + PROMPT_VERSION + provider + model + 정규화된 입력)}`, 7일 |
| 캐시 무효화 | 목표가 바뀌면 입력 해시가 달라져 자연히 새로 생성                                       |

캐시는 사용자별로 분리한다. 같은 입력이라도 다른 사용자의 키로 생성된 결과를 공유하지 않는다.

## 템플릿 폴백

`@kkiri/domain`의 `buildTemplateRetro(input)`이 만든다. 웹·앱에서도 같은 함수를 import해, 네트워크 없이도 즉시 초안을 채울 수 있다.

```text
## 오늘 한 일
- [x] 라우트 핸들러 테스트 작성
- [x] 커서 페이지네이션 구현

## 남은 일
- [ ] OG 이미지 생성

## 다음 세션
- OG 이미지 생성 마무리하기
```

## 기록

`AiUsage`에 provider, 모델, 입력·출력 토큰 수, 지연 시간, outcome(`ok`, `cached`, `fallback:<reason>`)을 남긴다. 프롬프트·응답 본문은 저장하지 않는다(초안은 사용자가 저장할 때 `Retro.aiDraft`에만). 설정 화면에서 "이번 달 사용 토큰"을 보여주는 데 쓴다.

## 테스트

- `credential-crypto`: 왕복, AAD 불일치 시 실패, 마스터 키 버전 선택, 변조된 태그 거부.
- provider 어댑터: HTTP 목(msw)으로 스트림 파싱, 401·429·타임아웃 정규화.
- 엔드포인트: 키 없음·invalid·rate limit·캐시 적중 각각의 SSE 이벤트 순서, 클라이언트 중단 시 abort 전파.
- 누출 검사: 테스트용 키 `sk-test-LEAKCHECK-...`로 전체 흐름을 돌린 뒤 로그 버퍼·응답·Sentry 테스트 transport에 해당 문자열이 없는지 확인.

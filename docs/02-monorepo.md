# 02. 모노레포와 패키지 설계

## 디렉터리

```text
kkiri/
├─ apps/
│  ├─ web/            # Next.js 16
│  ├─ mobile/         # Expo (React Native)
│  └─ api/            # NestJS: main.ts(api) + worker.ts(worker)
├─ packages/
│  ├─ schema/         # Zod 스키마 + 추론 타입 + 에러 코드 enum
│  ├─ domain/         # 순수 비즈니스 로직 (스트릭, 세션 상태, 권한, 템플릿 회고)
│  ├─ realtime/       # Socket.IO 이벤트 맵 타입, 이벤트 이름 상수
│  ├─ api-client/     # fetch 클라이언트 + TanStack Query key/hook 팩토리
│  └─ config/         # tsconfig, eslint, prettier 프리셋, env 파서
├─ docs/
├─ docker-compose.yml # 로컬 Postgres, Redis
├─ turbo.json
├─ pnpm-workspace.yaml
└─ .nvmrc
```

## 패키지 경계

```mermaid
flowchart LR
  schema["@kkiri/schema"]
  domain["@kkiri/domain"]
  realtime["@kkiri/realtime"]
  client["@kkiri/api-client"]
  config["@kkiri/config"]
  web["apps/web"]
  mobile["apps/mobile"]
  api["apps/api"]
  domain --> schema
  realtime --> schema
  client --> schema
  client --> realtime
  web --> client & domain & realtime
  mobile --> client & domain & realtime
  api --> schema & domain & realtime
```

화살표는 import 방향이다. 규칙:

- `packages/*`는 `apps/*`를 import하지 않는다.
- `schema`, `domain`, `realtime`은 런타임 의존성이 `zod`, 날짜 라이브러리(`@date-fns/tz`) 외에 없다. React·Nest·Node 전용 API(`fs`, `crypto`) 금지 → 웹·앱·서버 어디서나 돈다.
- `api-client`의 hook 부분만 `@tanstack/react-query`를 peer dependency로 가진다. API 서버는 `api-client`를 import하지 않는다.
- 순환 의존은 `eslint-plugin-import`의 `no-cycle`로 막는다.

### 각 패키지의 공개 API

| 패키지       | 예시 export                                                                                       |
| ------------ | ------------------------------------------------------------------------------------------------- |
| `schema`     | `StudySchema`, `CreateStudyInput`, `GoalSchema`, `GoalChange`, `ErrorCode`, `CursorPage<T>`       |
| `domain`     | `nextStreak`, `getSessionStatus`, `canCheckIn`, `can`, `buildTemplateRetro`, `toLocalDate`        |
| `realtime`   | `ServerToClientEvents`, `ClientToServerEvents`, `SocketData`, `EVENTS`, `roomOf(sessionId)`       |
| `api-client` | `createApiClient({baseUrl, getAuthHeader, fetch})`, `queryKeys`, `useStudy`, `useToggleGoal(...)` |
| `config`     | `tsconfig/base.json`, `eslint/{base,next,expo,nest}.js`, `parseEnv(schema)`                       |

`api-client`는 플랫폼 차이를 생성자 인자로 받는다. 웹은 `credentials: "include"`(쿠키), 앱은 `getAuthHeader: () => "Bearer " + token`, 스트리밍이 필요한 AI 호출은 앱에서 `expo/fetch`를 주입한다.

```ts
// packages/api-client/src/client.ts
export interface ApiClientOptions {
  baseUrl: string;
  /** Returns an Authorization header value, or undefined to rely on cookies. */
  getAuthHeader?: () => Promise<string | undefined>;
  /** Injected so mobile can pass expo/fetch (supports streaming). */
  fetch?: typeof globalThis.fetch;
}
```

## 빌드 방식

내부 패키지는 **빌드하지 않고 TS 소스를 그대로 export**한다(Just-in-Time 패키지). 빌드 단계를 줄여 개발 루프를 빠르게 한다.

```jsonc
// packages/schema/package.json
{
  "name": "@kkiri/schema",
  "private": true,
  "type": "module",
  "exports": { ".": "./src/index.ts" },
  "scripts": { "typecheck": "tsc --noEmit", "test": "vitest run", "lint": "eslint ." },
}
```

| 소비자 | 처리                                                                            |
| ------ | ------------------------------------------------------------------------------- |
| web    | `next.config.ts`의 `transpilePackages: ["@kkiri/*"]`                            |
| mobile | Metro는 pnpm 워크스페이스를 지원. `node-linker=hoisted`는 Expo 권장에 따라 설정 |
| api    | `tsup`으로 `main.ts`, `worker.ts`를 번들(내부 패키지 포함, 외부 의존 제외)      |

## Turborepo 파이프라인

```jsonc
// turbo.json
{
  "$schema": "https://turbo.build/schema.json",
  "globalEnv": ["NODE_ENV"],
  "tasks": {
    "db:generate": { "cache": false },
    "build": {
      "dependsOn": ["^build", "db:generate"],
      "outputs": [".next/**", "!.next/cache/**", "dist/**"],
    },
    "typecheck": { "dependsOn": ["^typecheck", "db:generate"] },
    "lint": {},
    "test": { "dependsOn": ["db:generate"], "outputs": ["coverage/**"] },
    "dev": { "cache": false, "persistent": true },
  },
}
```

- 원격 캐시: Vercel Remote Cache(`TURBO_TOKEN`, `TURBO_TEAM`을 CI 시크릿으로).
- PR CI는 `turbo run lint typecheck test --affected`로 변경 영향 범위만 실행한다.
- 측정 포인트(이력서용): 캐시 미적중/적중 시 CI 시간, `--affected` 적용 전후.

## 버전 고정

1주차에 최신 안정판으로 고정하고 12주차까지 메이저 업그레이드는 하지 않는다.

| 대상        | 고정 방법                                              |
| ----------- | ------------------------------------------------------ |
| Node        | `.nvmrc` = 22 (LTS), `engines.node`                    |
| pnpm        | 루트 `package.json`의 `packageManager`                 |
| Next.js     | `16.x` 정확한 버전                                     |
| Expo SDK    | `expo` 정확한 버전, 나머지는 `npx expo install`로 맞춤 |
| NestJS      | `11.x`                                                 |
| Prisma      | 정확한 버전, `prisma`와 `@prisma/client` 동일          |
| 공통 의존성 | `pnpm.overrides`로 zod, react 버전을 하나로            |

Renovate는 patch/minor만 자동 PR, major는 비활성화한다.

## FSD 규칙과 린트

웹·앱 모두 `src/` 아래 `app → views → widgets → features → entities → shared` 계층을 쓴다(FSD의 `pages`는 Next.js와 겹쳐 `views`로 부른다).

규칙:

1. 상위 계층만 하위 계층을 import한다(`features`는 `entities`, `shared`만).
2. 같은 계층의 다른 슬라이스를 import하지 않는다(`features/toggle-goal` → `features/add-goal` 금지). 조합은 상위 계층(`widgets`)에서 한다.
3. 슬라이스는 `index.ts`(public API)로만 import한다. `features/toggle-goal/model/use-toggle.ts` 직접 import 금지.
4. 라우팅 폴더(`app/`)의 파일은 `src/views/*`를 re-export만 한다.

```js
// packages/config/eslint/fsd.js (발췌)
export const fsdBoundaries = {
  plugins: ['boundaries'],
  settings: {
    'boundaries/elements': [
      { type: 'app', pattern: 'src/app/*' },
      { type: 'views', pattern: 'src/views/*', capture: ['slice'] },
      { type: 'widgets', pattern: 'src/widgets/*', capture: ['slice'] },
      { type: 'features', pattern: 'src/features/*', capture: ['slice'] },
      { type: 'entities', pattern: 'src/entities/*', capture: ['slice'] },
      { type: 'shared', pattern: 'src/shared/*' },
    ],
  },
  rules: {
    'boundaries/element-types': [
      'error',
      {
        default: 'disallow',
        rules: [
          { from: 'app', allow: ['views', 'widgets', 'features', 'entities', 'shared'] },
          { from: 'views', allow: ['widgets', 'features', 'entities', 'shared'] },
          { from: 'widgets', allow: ['features', 'entities', 'shared'] },
          { from: 'features', allow: ['entities', 'shared'] },
          { from: 'entities', allow: ['shared'] },
          { from: 'shared', allow: ['shared'] },
        ],
      },
    ],
    'boundaries/entry-point': [
      'error',
      {
        default: 'disallow',
        rules: [{ target: ['views', 'widgets', 'features', 'entities'], allow: 'index.ts' }],
      },
    ],
  },
};
```

### 슬라이스 대응표 (웹 ↔ 앱 같은 이름)

| 계층     | 슬라이스                                                                                                                                     |
| -------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| views    | `landing`, `study-explore`, `study-detail`, `profile`, `dashboard`, `session-room`, `retro`, `study-manage`, `settings-ai`                   |
| widgets  | `session-board`, `presence-bar`, `shared-timer`, `study-card-list`, `contribution-heatmap`, `upcoming-sessions`                              |
| features | `apply-study`, `approve-member`, `check-in`, `add-goal`, `toggle-goal`, `delete-goal`, `summarize-retro`, `register-ai-key`, `control-timer` |
| entities | `study`, `study-session`, `goal`, `user`, `membership`                                                                                       |
| shared   | `ui`, `lib`(socket, date), `config`, `api`(api-client 인스턴스)                                                                              |

## 코드 규칙

- TypeScript `strict`, `noUncheckedIndexedAccess`. `any` 금지(`@typescript-eslint/no-explicit-any: error`).
- `console.log` 금지(`no-console: error`). 서버는 pino 로거, 클라이언트는 `shared/lib/logger`(개발에서만 출력, 운영은 Sentry breadcrumb).
- `// TODO`는 이슈 번호 필수(`// TODO(#12): ...`), 린트 규칙으로 검사.
- 커밋: `feat:` `fix:` `docs:` `refactor:` `test:` `chore:`. 브랜치: `main ← develop ← feature/*`.

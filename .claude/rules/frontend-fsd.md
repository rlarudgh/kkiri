---
paths:
  - 'apps/web/**'
  - 'apps/admin/**'
---

# 웹: Feature-Sliced Design

`apps/web/src`와 `apps/admin/src`(관리자 콘솔)는 FSD를 따른다. `eslint-plugin-boundaries`(`packages/config/eslint/index.js`의 `fsd` 프리셋)가 계층 방향과 같은 계층 간 import를 막는다 — `pnpm --filter @kkiri/web lint`가 통과해야 한다.

## 계층

위에서 아래로만 import한다. 같은 계층의 다른 슬라이스는 import하지 않는다.

| 계층       | 책임                                                                                | 예                                             |
| ---------- | ----------------------------------------------------------------------------------- | ---------------------------------------------- |
| `app`      | 전역 Provider, 전역 스타일. 슬라이스 없음                                           | `src/app/providers/query-provider.tsx`         |
| `views`    | FSD의 `pages`. 라우트 하나의 화면 조립, `params`/`searchParams` 해석, Suspense 경계 | `views/session-room`, `views/study-detail`     |
| `widgets`  | 여러 feature/entity를 묶은 독립 블록                                                | `widgets/session-board`, `widgets/site-header` |
| `features` | 사용자 행동 하나(뮤테이션 + 그 UI)                                                  | `features/check-in`, `features/toggle-goal`    |
| `entities` | 도메인 객체의 표시와 조회                                                           | `entities/study`(StudyCard, getStudy)          |
| `shared`   | 비즈니스를 모르는 코드: UI 원시 컴포넌트, API 클라이언트, env, 유틸                 | `shared/ui`, `shared/api`, `shared/lib`        |

- `pages` 대신 `views`인 이유: Next 라우터 디렉터리 이름과 겹치지 않게 하려고.
- Next 라우트 파일(`apps/web/app/**/page.tsx`, `layout.tsx`)은 FSD 밖의 얇은 껍데기다. `@/views/*`를 렌더하고 `params`를 넘기는 일만 한다. 데이터 조회·UI를 라우트 파일에 쓰지 않는다. 예외: `app/api/**` 라우트 핸들러, `sitemap.ts`, `robots.ts`.
- `proxy.ts`는 `@/shared/*`만 import한다.

## 슬라이스 Public API

- 슬라이스 밖에서는 `index.ts`로만 import한다: `@/features/check-in` (O), `@/features/check-in/ui/check-in-button` (X).
- 서버 전용 코드(`server-only`를 import하는 fetcher)는 `server.ts` 두 번째 엔트리로 분리한다: `@/entities/study/server`. `index.ts`가 서버 코드를 다시 export하면 클라이언트 번들에 섞여 빌드가 깨진다.
- `shared`는 슬라이스가 없으므로 세그먼트 단위로 import한다: `@/shared/ui`, `@/shared/api`, `@/shared/api/server`, `@/shared/lib`, `@/shared/config`.
- 현재 deep import 금지는 린트로 강제되지 않는다(코드는 지키고 있음). 리뷰에서 확인하고, 강제하려면 `boundaries/entry-point` 규칙 추가를 별도 PR로 제안한다.

## 세그먼트

`ui/`(컴포넌트), `api/`(조회 함수), `model/`(훅·상태·스토어), `lib/`(슬라이스 전용 순수 함수).

- 필요한 세그먼트만 만든다. 빈 폴더나 파일 하나를 위한 `model/`은 만들지 않는다.
- 훅이 컴포넌트 하나에만 쓰이면 `ui/` 옆에 둬도 된다(`views/session-room/ui/use-session-realtime.ts`). 두 컴포넌트 이상이 쓰게 되면 `model/`로 옮긴다.

## Cross-import가 필요해 보일 때

같은 계층 두 슬라이스를 함께 써야 하면 한 단계 위에서 조합한다.

- feature A가 feature B의 버튼을 쓰고 싶다 → 둘을 widget이나 view에서 나란히 배치한다.
- entity가 다른 entity 타입이 필요하다 → 타입은 `@kkiri/schema`에서 가져온다(웹 entity끼리 import하지 않는다).
- 여러 슬라이스가 같은 로직을 쓴다 → 비즈니스 규칙이면 `@kkiri/domain`, 아니면 `shared/lib`.

## 재사용 컴포넌트 vs 비즈니스 기능

- `shared/ui`: 도메인 단어(스터디, 목표, 세션)를 모르는 컴포넌트만. props로 모든 걸 받는다(`Button`, `Card`, `Badge`, `PageHeader`).
- `entities/*/ui`: 도메인 객체를 보여주지만 바꾸지 않는다(`StudyCard`, `GoalRow`).
- `features/*`: 데이터를 바꾸는 행동. TanStack mutation과 그 버튼/폼이 같이 있다(`CheckInButton`, `AddGoalForm`).

## 서버 / 클라이언트 컴포넌트

- 기본은 서버 컴포넌트. `'use client'`는 상태·이벤트·브라우저 API·TanStack Query가 필요한 가장 작은 컴포넌트에만 붙인다.
- 서버 컴포넌트의 데이터 조회: 공개 데이터는 `entities/*/server.ts`의 `'use cache'` 함수, 로그인 데이터는 `serverApi()`(`@/shared/api/server`).
- 클라이언트 컴포넌트는 `@/shared/api`의 `api`와 `@kkiri/api-client`의 `queryKeys`를 쓴다. 서버에서 받은 값은 `initialData`로 넘긴다.
- 클라이언트 컴포넌트에서 `@/shared/api/server`나 `*/server`를 import하지 않는다.

## 과도한 추상화 방지

- 파일 하나짜리 슬라이스도 정상이다. 세그먼트·래퍼·배럴을 미리 만들지 않는다.
- 공통 컴포넌트·훅은 두 번째 사용처가 생길 때 추출한다.
- 화면 하나에서만 쓰는 조합은 `views`에 그대로 둔다. widget으로 올리는 건 두 화면 이상이 쓸 때.

## 관리자 콘솔 (`apps/admin`)

- 같은 FSD 계층을 쓴다. 화면은 `views/{dashboard,studies,users,login}`, 행동은 `features/{auth,moderate-study,moderate-user}`, 틀은 `widgets/admin-shell`.
- 브라우저에서 API를 부르지 않는다. 조회는 서버 컴포넌트에서 `adminRead`, 변경은 Server Action에서 `adminWrite`(`@/shared/api`, server-only)로 한다. TanStack Query·`NEXT_PUBLIC_*` env를 쓰지 않는다.
- Server Action은 직접 POST로도 호출된다. 입력은 `@kkiri/schema`로 다시 검증하고, 인가는 API(`AdminGuard`)가 매 호출 확인한다.
- Cache Components를 켜지 않는다. 모든 화면은 요청마다 렌더한다.
- 클라이언트 컴포넌트는 `@/shared/api`에서 `import type`만 한다(서버 코드가 번들에 섞이지 않게).

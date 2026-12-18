---
name: add-web-slice
description: kkiri 웹(apps/web)에 화면, 위젯, 기능, 엔티티를 추가할 때 쓰는 절차. FSD 계층을 판정하고 public API·서버/클라이언트 경계·Cache Components 규칙에 맞게 슬라이스를 만든다.
---

# 웹 슬라이스 추가

`.claude/rules/frontend-fsd.md`, `frontend-next.md`를 따른다.

## 1. 계층 판정

위에서부터 처음 "예"인 계층에 둔다.

| 질문                                                             | 계층       |
| ---------------------------------------------------------------- | ---------- |
| URL 하나의 화면 전체인가?                                        | `views`    |
| 여러 기능/엔티티를 묶은 블록이고, 두 화면 이상에서 쓰이는가?     | `widgets`  |
| 사용자가 데이터를 바꾸는 행동 하나인가(버튼·폼 + 뮤테이션)?      | `features` |
| 도메인 객체(스터디·세션·목표·사용자)를 보여주거나 조회만 하는가? | `entities` |
| 도메인 단어를 몰라도 되는 범용 UI·유틸인가?                      | `shared`   |

- 기존 슬라이스에 넣을 수 있으면 새 슬라이스를 만들지 않는다.
- 화면 하나에서만 쓰는 조합은 widget으로 올리지 말고 view 안에 둔다.

## 2. 파일 만들기

```
src/<layer>/<slice-name>/
  index.ts        # 슬라이스 밖으로 내보낼 것만 export
  ui/<name>.tsx   # 컴포넌트
  api/<name>.ts   # (entities) 조회 함수 — 서버 전용이면 server-only
  server.ts       # (서버 전용 조회가 있을 때만) api/의 서버 함수 export
```

- 슬라이스 이름은 kebab-case, 기능은 동사-명사(`toggle-goal`, `apply-study`).
- `model/`, `lib/`는 실제로 필요할 때만.

## 3. 서버 / 클라이언트

- 기본은 서버 컴포넌트. 상호작용이 필요한 가장 작은 컴포넌트에만 `'use client'`.
- 공개 데이터 조회(entities): `api/*.ts`에 `import 'server-only'`, 함수 안에 `'use cache'`, `cacheLife(...)`, `cacheTag('<entity>:<key>')`. `server.ts`로만 export.
- 로그인 데이터(views): `const api = await serverApi()` (`@/shared/api/server`).
- 클라이언트: `api`(`@/shared/api`) + `queryKeys`(`@kkiri/api-client`), 서버에서 받은 값은 `initialData`.

## 4. 화면(views)이면 라우트 연결

- `apps/web/app/<영역>/<경로>/page.tsx`는 view만 렌더한다:

```tsx
import { ThingPage } from '@/views/thing';
export default function Page({ params }: PageProps<'/app/things/[id]'>) {
  return <ThingPage params={params} />;
}
```

- view 안에서 `params`/`searchParams`/`cookies()`는 `<Suspense>` 안 자식 컴포넌트에서 await.
- 메타데이터가 필요하면 `generateMetadata`를 view 슬라이스에서 export해 라우트 파일에서 다시 export.
- 로그인 필요 화면은 `app/app/**` 아래(proxy가 보호).

## 5. 스타일

- `@/shared/ui`의 `Card`, `Button`/`buttonClass`, `Badge`, `PageHeader`, `Field`, `EmptyState`, `Skeleton`을 우선 사용.
- 강조색은 `brand-*`만. 그라디언트·글로우·장식 아이콘 없이. 상세는 `.claude/rules/web-design.md`, 화면 디자인 절차는 `/ui-design`.

## 6. 검증

```bash
pnpm --filter @kkiri/web lint        # FSD 경계 위반
pnpm --filter @kkiri/web typecheck
pnpm --filter @kkiri/web test
pnpm --filter @kkiri/web build       # Cache Components 오류 확인 (라우트·캐시를 바꿨을 때)
```

순수 로직(포맷·계산)을 추가했으면 `apps/web/test/`에 테스트. 마지막으로 `fsd-reviewer` 에이전트로 검토한다.

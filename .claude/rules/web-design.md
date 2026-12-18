---
paths:
  - 'apps/web/**'
  - 'apps/admin/**'
  - 'packages/ui/**'
---

# 웹: UI 디자인 규칙

토큰·타입 스케일·컴포넌트 목록의 상세는 `.claude/skills/ui-design/references/design-system.md`. 새 화면·컴포넌트를 만들 땐 `/ui-design` 스킬 절차를 따른다.

## 원칙

- 라이트 전용, 평평하고 조용한 UI. 정보(목표, 진행, 사람)가 주인공이고 장식은 없다.
- 포인트 컬러는 `brand-*` 하나. 주 버튼·진행 상태·강조 숫자·선택 상태에만 쓴다. 나머지는 `ink` / `ink-soft` / `muted` / `line` / `subtle` 회색조.
- 쓰지 않는 것(의도적으로 제거함): 그라디언트, 블러·글래스, 글로우 그림자, 장식용 아이콘·이모지, 영문 eyebrow 라벨(`FEATURES` 같은 대문자 소제목), 다크 모드.

## 토큰

- 색·폰트·그림자는 `src/app/styles/globals.css`의 `@theme` 토큰만 쓴다. 컴포넌트에 hex/rgb를 쓰지 않는다. 새 색이 필요하면 토큰을 추가한다.
- 포인트 색을 바꿀 땐 `brand` 스케일만 고친다(히트맵 `grass-*`도 같은 계열로 맞춘다).
- 상태색은 Tailwind 기본 팔레트를 의미에 고정해 쓴다: 성공 `emerald`, 경고 `amber`, 오류 `red`. 배경 `-50`, 글자 `-600/700`.
- `!important`, 인라인 `style`로 색 지정 금지. 인라인 `style`은 런타임 수치(아바타 크기, 진행률 너비)에만.

## 형태

- 카드: `rounded-xl border border-line bg-white`. 그림자는 없거나 `shadow-card`, 떠 있는 요소(팝오버·드롭다운)만 `shadow-lift`.
- radius: 배지·작은 버튼 `md`, 버튼·입력 `lg`, 카드·섹션 `xl`, 아바타·pill `full`. 이보다 크게 둥글리지 않는다.
- 레이아웃 폭은 `max-w-6xl`(+ `px-5 sm:px-8`)이 기본, 폼·단일 콘텐츠는 `max-w-md`~`max-w-2xl`.
- 반응형은 모바일 우선. 브레이크포인트는 `sm`·`lg`만 쓴다.

## 타이포그래피

- Pretendard(`pretendard` 패키지), `body`에 `letter-spacing: -0.015em`, `word-break: keep-all` 전역 적용. 컴포넌트에서 다시 지정하지 않는다.
- 크기는 정해진 단계만: 13 · 14(`text-sm`) · 15 · 17 · 20 · 26 · 30 · 40/48(랜딩). 임의 값을 새로 만들지 않는다.
- 숫자가 바뀌는 곳(타이머, 카운트, 통계)은 `tabular-nums`.
- 카피는 한국어, 짧고 구체적으로. 버튼은 동사로 끝낸다("체크인하기", "목표 추가").

## 컴포넌트

- 원시 컴포넌트는 `packages/ui`(`@kkiri/ui`)에 있고 앱에서는 `@/shared/ui`로 다시 export해 쓴다(`Button`, `buttonClass`, `Card`, `Badge`, `Field`, `Input`, `Textarea`, `Select`, `Avatar`, `Skeleton`, `EmptyState`, `ErrorText`, `PageHeader`, `toast`)를 먼저 쓴다. 같은 모양을 슬라이스에서 다시 만들지 않는다.
- 새 원시 컴포넌트는 `packages/ui/src`(`primitives.tsx`, `button.tsx` 또는 새 파일)에 추가하고 `packages/ui/src/index.ts`와 각 앱의 `shared/ui/index.ts`로 export한다. 비즈니스를 아는 컴포넌트는 `@kkiri/ui`나 `shared`에 두지 않는다.
- 토큰은 `packages/ui/src/theme.css` 하나다. 각 앱의 `globals.css`는 `@import '@kkiri/ui/theme.css'`와 `@source`(패키지 클래스 스캔)만 둔다.
- 링크를 버튼처럼 보이게 할 땐 `<Link className={buttonClass('secondary')}>`. `<a>` 안에 `<button>` 금지.
- 클래스 합치기는 `cn()`. `tailwind-merge`가 아니므로 충돌하는 유틸(`p-6`와 `p-4`)을 `className`으로 덮어쓰면 결과가 CSS 순서에 달린다 — 변형이 필요하면 prop(`variant`, `size`, `tone`)으로 연다.

## 상태와 접근성

- 서버가 변경을 받아들였을 때(뮤테이션 `onSuccess`)만 `toast('…했어요')`로 알린다. 요청 전·낙관적 업데이트 시점에 띄우지 않는다. 오류는 토스트가 아니라 폼 옆 `ErrorText`로 보여준다.
- 결과가 이미 화면에 바로 보이는 잦은 동작(목표 추가·완료·삭제, 타이머)에는 토스트를 띄우지 않는다.

- 모든 데이터 영역은 로딩(`Skeleton`, Suspense fallback)·빈 상태(`EmptyState`)·오류(`ErrorText`, `role="alert"`)를 갖는다.
- 포커스는 `focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500`(버튼 기준). `outline-none`만 남기지 않는다.
- 아이콘만 있는 버튼·색만으로 전달하는 정보에는 `aria-label`. 토글은 `aria-pressed`, 실시간으로 바뀌는 영역(타이머, 접속자)은 `aria-live="polite"`.
- 글자 대비는 본문 `ink`/`ink-soft`, 보조 `muted`까지. `gray-400`은 placeholder에만.
- `<img>`는 `alt` 필수, 크기를 지정해 레이아웃 이동을 막는다.

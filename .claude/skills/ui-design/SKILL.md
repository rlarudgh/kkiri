---
name: ui-design
description: kkiri 웹(apps/web)의 화면·컴포넌트를 새로 디자인하거나 기존 UI의 모양을 바꿀 때 쓰는 절차. 토큰·타입 스케일·원시 컴포넌트 재사용, 상태(로딩·빈·오류), 접근성 점검까지 다룬다. 레이아웃·색·간격·카피를 정할 때 사용한다.
---

# UI 디자인

필수 규칙은 `.claude/rules/web-design.md`, 토큰·스케일·컴포넌트 카탈로그는 `references/design-system.md`. 슬라이스 위치(FSD 계층) 판정은 `/add-web-slice`가 담당하고, 이 스킬은 "어떻게 보이는가"를 다룬다.

## 1. 정보 먼저

- 화면이 답해야 할 질문 하나를 적는다(예: "오늘 세션에서 누가 무엇을 하고 있나"). 그 답이 화면에서 가장 크고 먼저 보여야 한다.
- 보여줄 데이터와 그 출처(`@kkiri/schema` 타입)를 나열한다. 없는 데이터를 위해 자리를 만들지 않는다.
- 화면당 주 행동(primary 버튼)은 하나. 나머지는 `secondary`/`ghost`.

## 2. 기존 패턴 찾기

- 비슷한 화면을 먼저 연다: 목록은 `widgets/study-explorer`·`entities/study/ui/study-card.tsx`, 상세는 `views/study-detail`, 실시간 보드는 `widgets/session-board`, 폼은 `features/create-study`.
- `@/shared/ui`의 원시 컴포넌트로 조립한다. 카탈로그는 `references/design-system.md` §컴포넌트.
- 같은 모양이 두 슬라이스 이상에서 필요하고 비즈니스를 모르면 `packages/ui`(`@kkiri/ui`)에 원시 컴포넌트로 올린다(variant는 prop + `Record<Variant, string>` 맵 패턴).

## 3. 레이아웃

- 페이지 상단은 `PageHeader`(제목, 설명, 우측 actions).
- 섹션 간 간격 `space-y-8`~`10`, 카드 안 `p-6`, 요소 간 `gap-2`~`4`. 스케일은 `references/design-system.md` §간격.
- 모바일 폭에서 먼저 확인하고 `sm:`/`lg:`로 넓힌다. 그리드는 `sm:grid-cols-2 lg:grid-cols-3` 정도까지.

## 4. 시각 위계

- 위계는 크기·굵기·회색 단계로 만든다. 색(brand)은 위계 도구가 아니라 "지금 행동/진행 중"의 신호다.
- 한 화면에 brand 색 요소가 3~4개를 넘으면 줄인다.
- 경계는 `border-line` 한 겹. 카드 안에 카드를 겹치지 않는다(필요하면 `bg-subtle` 영역이나 구분선).

## 5. 상태 설계

모든 데이터 영역에 대해 다섯 상태를 정하고 구현한다.

| 상태       | 처리                                                                      |
| ---------- | ------------------------------------------------------------------------- |
| 로딩       | 최종 모양과 같은 크기의 `Skeleton`(Suspense fallback). 스피너 단독은 피함 |
| 빈 상태    | `EmptyState` — 무엇이 없는지 + 다음 행동 한 줄(가능하면 버튼)             |
| 오류       | `ErrorText`(`role="alert"`), 재시도 가능하면 버튼                         |
| 일부/긴 값 | `line-clamp-*`, `truncate`, `min-w-0`; 긴 한글 이름·URL로 확인            |
| 권한 없음  | 숨기지 말지 판단: 보이되 비활성 + 이유 hint, 또는 아예 렌더하지 않음      |

실시간 영역은 추가로: 연결 끊김 표시, 낙관적 업데이트 실패 시 되돌림이 눈에 보이는지.

## 6. 카피

- 한국어, 해요체("없어요", "보여요"). "~습니다"와 섞지 않는다. 제목은 명사형, 버튼은 동사("목표 추가", "체크인하기").
- 오류 문구는 원인 + 할 수 있는 일("체크인 시간이 지났어요. 다음 세션에서 다시 시도해 주세요"). 분기는 `ApiError.code`로 하고, 같은 코드의 문구가 여러 슬라이스에 필요해지면 `shared/lib`에 `Record<ErrorCode, string>` 맵으로 모은다.
- 숫자에는 단위("3명", "25분").

## 7. 점검

- [ ] 토큰 외 색(hex, 임의 `gray-*` 남용) 없음 — `grep -nE '#[0-9a-fA-F]{3,6}|rgb\(' <변경 파일>`
- [ ] 정해진 타입 스케일 밖의 `text-[..px]` 없음
- [ ] 그라디언트·블러·글로우·장식 아이콘·영문 eyebrow 없음
- [ ] 로딩·빈·오류 상태 존재
- [ ] 키보드만으로 조작 가능, 포커스 링 보임, 아이콘 버튼에 `aria-label`
- [ ] 375px 폭에서 가로 스크롤 없음
- [ ] `pnpm --filter @kkiri/web lint && pnpm --filter @kkiri/web typecheck`, 라우트를 바꿨으면 `build`
- [ ] 실제 화면 확인: `pnpm dev` 후 브라우저로 열어 본다(`/run` 스킬)
- [ ] 변경 후 `fsd-reviewer` 에이전트 검토

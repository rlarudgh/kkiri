# kkiri 디자인 시스템 레퍼런스

단일 출처는 코드다: 토큰 `packages/ui/src/theme.css`, 컴포넌트 `packages/ui/src/`(앱에서는 `@/shared/ui`로 import). 이 문서와 코드가 다르면 코드가 맞고, 이 문서를 고친다.

## 색

### 브랜드 (포인트 컬러 하나)

| 토큰        | 값        | 용도                                       |
| ----------- | --------- | ------------------------------------------ |
| `brand-50`  | `#eef3ff` | brand 배지 배경, 선택된 행 배경            |
| `brand-100` | `#dce6ff` | 포커스 ring, 아바타 배경, 텍스트 선택      |
| `brand-200` | `#bfd1ff` | 진행 바 트랙(필요 시)                      |
| `brand-300` | `#93b1ff` | primary 버튼 disabled                      |
| `brand-400` | `#6189ff` | —                                          |
| `brand-500` | `#3d68ff` | 포커스 outline, 입력 focus border          |
| `brand-600` | `#2b52f2` | primary 버튼, 진행 중 숫자(타이머)         |
| `brand-700` | `#2140c7` | primary hover, brand 배지 글자, 링크 hover |

### 회색조

| 토큰       | 값        | 용도                               |
| ---------- | --------- | ---------------------------------- |
| `ink`      | `#111827` | 제목, 본문 강조                    |
| `ink-soft` | `#4b5563` | 본문                               |
| `muted`    | `#6b7280` | 보조 설명, 메타 정보, hint         |
| `line`     | `#e8ebf0` | 테두리, 구분선                     |
| `subtle`   | `#f6f7f9` | hover 배경, 비활성 입력, 중립 배지 |
| `surface`  | `#ffffff` | 카드                               |
| `canvas`   | `#ffffff` | 페이지 배경                        |

hover 테두리는 `gray-300`, 빈 상태 점선은 `gray-200`, placeholder는 `gray-400`(기존 코드 기준).

### 상태

| 의미 | 배경         | 글자          | 예                   |
| ---- | ------------ | ------------- | -------------------- |
| 성공 | `emerald-50` | `emerald-700` | `Badge tone=success` |
| 경고 | `amber-50`   | `amber-700`   | `Badge tone=warn`    |
| 오류 | `red-50`     | `red-600`     | `ErrorText`, danger  |

### 히트맵

`grass-0`(빈 칸) → `grass-4`. brand 계열. 단계는 활동량 구간 5개.

## 타이포그래피

폰트 Pretendard Variable, 전역 `letter-spacing: -0.015em`, `keep-all`.

| 크기               | 굵기             | 용도                                  |
| ------------------ | ---------------- | ------------------------------------- |
| `text-[48px]`/`40` | bold             | 랜딩 히어로(모바일 40, `sm` 48)       |
| `text-[32px]`      | semibold         | 타이머 숫자(`font-mono tabular-nums`) |
| `text-[30px]`      | bold             | 상세 페이지 제목(스터디)              |
| `text-[26px]`      | bold             | `PageHeader` 제목                     |
| `text-[20px]`      | extrabold        | 로고 워드마크                         |
| `text-[17px]`      | bold             | 카드 제목                             |
| `text-[15px]`      | medium~semibold  | 페이지 설명, 큰 버튼                  |
| `text-sm`(14)      | regular~semibold | 본문, 입력, 기본 버튼, 라벨           |
| `text-[13px]`      | semibold         | 작은 버튼                             |
| `text-xs`(12)      | semibold/regular | 배지, hint, 필드 오류                 |

제목에는 `leading-tight tracking-tight`, 본문 긴 글에는 `leading-relaxed`.

## 형태

| 요소            | radius         | 테두리 / 그림자                               |
| --------------- | -------------- | --------------------------------------------- |
| 배지, 작은 버튼 | `rounded-md`   | 없음                                          |
| 버튼, 입력      | `rounded-lg`   | secondary·입력 `border-line`                  |
| 카드, 섹션      | `rounded-xl`   | `border-line`, 그림자 없음 또는 `shadow-card` |
| 팝오버, 메뉴    | `rounded-xl`   | `border-line` + `shadow-lift`                 |
| 아바타, pill    | `rounded-full` | —                                             |

## 간격과 레이아웃

- 컨테이너: `mx-auto max-w-6xl px-5 sm:px-8`, 메인 `py-10`. 헤더 높이 `h-16`.
- 좁은 콘텐츠: 폼·로그인 `max-w-md`, 글 `max-w-2xl`.
- 카드 패딩 `p-6`(작은 카드 `p-5`), 빈 상태 `px-6 py-12`.
- 요소 간: 촘촘 `gap-1.5`/`2`, 기본 `gap-3`/`4`, 섹션 `gap-8`/`10`, 세로 스택 `space-y-1.5`(라벨-입력) ~ `space-y-10`(섹션).
- 브레이크포인트: `sm`(640) 위주, 다열 그리드에만 `lg`.

## 컴포넌트 (`@kkiri/ui` → `@/shared/ui`)

| 컴포넌트                    | API                                                                                              | 쓰임                                     |
| --------------------------- | ------------------------------------------------------------------------------------------------ | ---------------------------------------- |
| `Button`                    | `variant: primary \| secondary \| ghost \| danger`, `size: sm \| md \| lg`; 기본 `type="button"` | 모든 버튼. 제출은 `type="submit"` 명시   |
| `buttonClass`               | `(variant, size) => string`                                                                      | `Link`를 버튼처럼                        |
| `Card`                      | div props                                                                                        | 묶음 컨테이너                            |
| `Badge`                     | `tone: neutral \| brand \| success \| warn`                                                      | 상태·카테고리 라벨                       |
| `Field`                     | `label`, `hint?`, `error?`, children                                                             | 라벨 + 입력 + hint/오류                  |
| `Input` `Textarea` `Select` | 네이티브 props                                                                                   | 폼 입력(높이 `h-11`)                     |
| `Avatar`                    | `src`, `name`, `size=28`                                                                         | 이미지 없으면 이니셜                     |
| `Skeleton`                  | `className`(크기)                                                                                | 로딩 자리                                |
| `EmptyState`                | `title`, children                                                                                | 빈 목록                                  |
| `ErrorText`                 | children(없으면 렌더 안 함)                                                                      | 폼·영역 오류                             |
| `PageHeader`                | `title`, `description?`, `eyebrow?`, `actions?`                                                  | 페이지 상단                              |
| `toast` / `Toaster`         | `toast(message)`; `Toaster`는 루트 레이아웃에 하나                                               | 서버 성공 확인(3초, 최대 3개, 하단 중앙) |

`PageHeader`의 `eyebrow`는 한국어 맥락 텍스트(예: 스터디 이름 › 세션)에만 쓴다. 영문 대문자 라벨 금지.

### 새 원시 컴포넌트 패턴

```tsx
type Tone = 'neutral' | 'brand';
const TONES: Record<Tone, string> = { neutral: '...', brand: '...' };

export function Thing({
  tone = 'neutral',
  className,
  ...props
}: HTMLAttributes<HTMLDivElement> & { tone?: Tone }) {
  return <div className={cn('공통 클래스', TONES[tone], className)} {...props} />;
}
```

- variant는 `Record<Variant, string>` 맵, 기본값은 인자에서.
- 네이티브 속성을 그대로 통과시킨다(`...props`).
- `cn()`은 단순 join이다. 충돌 유틸을 `className`으로 덮어쓰지 않도록 variant/size prop을 연다.

## 모션

- `transition`(기본 150ms)만. hover 색 변화, 그룹 hover 시 제목 색(`group-hover:text-brand-700`).
- 로딩은 `animate-pulse`. 그 외 진입 애니메이션, 바운스, 패럴랙스는 쓰지 않는다.

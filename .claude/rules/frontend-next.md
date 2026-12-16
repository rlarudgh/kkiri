---
paths:
  - 'apps/web/**'
---

# 웹: Next.js 16 규칙

학습 데이터와 다른 Next다. 낯선 API는 `apps/web/node_modules/next/dist/docs/`를 먼저 읽는다.

## Cache Components (`cacheComponents: true`, `partialPrefetching: true`)

- `params`, `searchParams`, `cookies()`, `headers()`는 `<Suspense>` 안의 자식 컴포넌트에서 await한다. 페이지 최상단에서 await하면 빌드가 실패한다(`views/*/ui/page.tsx` 패턴 참고).
- 서버 코드의 `new Date()`, `Math.random()`은 `'use cache'` 함수 안에서만. 예: 프로필의 연도는 `getProfile`이 계산해 반환한다.
- `dynamicParams` 대신 알 수 없는 값은 `notFound()`.
- 공개 데이터 조회는 `'use cache'` + `cacheLife` + `cacheTag`. 쓰는 태그: `study:{slug}`, `studies:featured`, `studies:sitemap`, `user:{username}`.
- 태그 무효화는 API가 `POST /api/revalidate`(`REVALIDATE_SECRET`, `shared/lib/revalidate.ts`의 Zod 검증·timing-safe 비교)를 호출해서 한다. 웹에서 직접 `revalidateTag`를 부르는 곳을 늘리지 않는다.
- API가 죽어도 빌드는 통과해야 한다: 캐시 fetcher는 실패 시 짧은 `cacheLife('seconds')`로 빈 값을 반환한다.
- 이런 오류는 `next dev`에서 안 보이고 `pnpm --filter @kkiri/web build`에서만 드러난다. 라우트·캐시를 바꿨으면 빌드한다.

## 라우팅과 인증

- `proxy.ts`(middleware 대체): `/app/**`에 세션 쿠키가 없으면 `/login?next=`로, `/`는 A/B 쿠키에 따라 `/landing/{a|b}`로 rewrite. 판단 로직은 `shared/lib/proxy-rules.ts`(테스트 있음)에 두고 `proxy.ts`는 얇게 유지한다.
- 공개 영역 `app/(site)/**`, 로그인 영역 `app/app/**`.
- `next` 파라미터는 `@kkiri/domain`의 `safeNextPath`로 검증한다(open redirect 방지).
- 쿠키 → API 전달은 `serverApi()`가 한다(Bearer, `no-store`). 서버 컴포넌트에서 fetch를 직접 쓰지 않는다.

## 클라이언트 데이터

- TanStack Query. query key는 `@kkiri/api-client`의 `queryKeys`만 쓴다(문자열 배열을 직접 만들지 않는다).
- 목표 보드는 소켓 이벤트를 `applySync`로 병합하고, 버전 공백이면 다시 조회한다. 뮤테이션 훅은 `@kkiri/api-client/react`.
- 소켓은 `shared/lib/socket.ts` 싱글턴(`/rt` 네임스페이스, websocket 전송).
- Idempotency-Key가 필요한 요청(목표 생성, 체크인)은 api-client 메서드가 `newIdempotencyKey()`로 붙인다. 재시도 시 같은 키를 넘긴다.

## 스타일

- Tailwind 4, 토큰은 `src/app/styles/globals.css`의 `@theme`. 라이트 전용.
- 포인트 컬러는 `brand-*` 하나. 주 버튼·진행 상태·강조 숫자에만 쓰고 나머지는 ink/muted/line 회색조.
- 폰트 Pretendard(`pretendard` 패키지 dynamic subset). 한글 줄바꿈은 `keep-all` 전역 설정.
- 그라디언트·블러·글로우 그림자·장식 아이콘·영문 eyebrow 라벨을 쓰지 않는다(의도적으로 제거함). 평평한 카드(`border-line`), 작은 radius.
- 새 원시 컴포넌트는 `shared/ui/primitives.tsx`나 `button.tsx`에 추가하고 `shared/ui/index.ts`로 export. 링크를 버튼처럼 보이게 할 땐 `buttonClass()`를 쓴다(`<a>` 안에 `<button>` 금지).

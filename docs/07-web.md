# 07. 웹 (Next.js 16)

## 라우트와 렌더링

`next.config.ts`에 `cacheComponents: true`를 켠다. 이 모드에서는 기본이 동적이고, `'use cache'`로 표시한 함수·컴포넌트만 캐시된다. 요청 데이터(`cookies()`, `searchParams`)를 읽는 부분은 `<Suspense>` 안에 둬야 정적 셸을 먼저 보낼 수 있다.

| 경로                                | 그룹       | 방식                         | 캐시 태그 / 수명                         | 비고                                         |
| ----------------------------------- | ---------- | ---------------------------- | ---------------------------------------- | -------------------------------------------- |
| `/`                                 | `(public)` | 정적 셸 + 캐시된 미리보기    | `studies:featured`, `cacheLife("hours")` | A/B 문구는 proxy rewrite로 `/landing/a\|b`   |
| `/studies`                          | `(public)` | 정적 셸 + 동적 목록(SSR)     | 목록은 캐시 안 함                        | `searchParams` 읽는 부분만 Suspense          |
| `/studies/[slug]`                   | `(public)` | 캐시 + on-demand 재검증(ISR) | `study:{slug}`, `cacheLife("days")`      | `generateMetadata`, OG 이미지 같은 캐시 사용 |
| `/u/[username]`                     | `(public)` | 캐시                         | `user:{username}`, `cacheLife("hours")`  | 잔디는 하루 단위로만 바뀜                    |
| `/login`                            | `(public)` | 정적                         |                                          | `next` 파라미터만 클라이언트에서 읽음        |
| `/app`                              | `(app)`    | 서버 prefetch + CSR          | 캐시 안 함                               | 대시보드                                     |
| `/app/sessions/[id]`                | `(app)`    | 서버 prefetch + CSR + 소켓   |                                          | 번들 예산 200KB gzip                         |
| `/app/sessions/[id]/retro`          | `(app)`    | CSR                          |                                          | SSE                                          |
| `/app/studies/new`, `[id]/manage`   | `(app)`    | 서버 prefetch + CSR          |                                          |                                              |
| `/app/studies/[slug]/apply`         | `(app)`    | CSR                          |                                          | 신청 폼                                      |
| `/app/settings`, `/app/settings/ai` | `(app)`    | CSR                          |                                          | 알림, AI 키                                  |
| `/privacy`, `/terms`                | `(public)` | 정적                         |                                          | 스토어 심사용                                |
| `/api/revalidate`                   | route      |                              |                                          | API 워커가 호출                              |
| `/.well-known/*`                    | route      | 정적                         |                                          | AASA, assetlinks (08-mobile)                 |

### 상세 페이지 (ISR)

```tsx
// apps/web/app/(public)/studies/[slug]/page.tsx
export { StudyDetailPage as default, generateMetadata } from '@/views/study-detail';
```

```tsx
// apps/web/src/views/study-detail/ui/page.tsx (개요)
import { getStudy } from '@/entities/study';

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const study = await getStudy(slug); // same cached call as the page
  return {
    title: `${study.title} · kkiri`,
    description: study.description.slice(0, 150),
    alternates: { canonical: `/studies/${study.slug}` },
  };
}

export async function StudyDetailPage({ params }: Props) {
  const { slug } = await params;
  const study = await getStudy(slug);
  return (
    <>
      <StudyHero study={study} />
      <StudySchedule study={study} />
      <Suspense fallback={<ApplyButtonSkeleton />}>
        <ApplyButton studyId={study.id} /> {/* reads cookie → dynamic hole */}
      </Suspense>
      <StudyJsonLd study={study} />
    </>
  );
}
```

- `getStudy`는 기획서의 `'use cache'` + `cacheTag("study:" + slug)` 구현을 그대로 쓴다.
- 신청 버튼은 로그인 여부·내 신청 상태에 따라 달라지므로 Suspense 안의 동적 영역으로 둔다. 페이지 나머지는 캐시된 HTML로 나간다.
- 없는 slug: API가 404면 `notFound()`. 이전 slug(301)면 `permanentRedirect()`.
- 빌드 시 미리 만들 slug: `generateStaticParams`로 활성 상위 100개. 나머지는 첫 요청 때 생성 후 캐시.

### 탐색 페이지 (SSR)

- 필터는 URL이 진실 공급원이다(`?tag=react&tag=ts&region=seoul&mode=offline`). 필터 변경 = `router.replace`.
- 첫 페이지는 서버에서 렌더링해 HTML에 포함(크롤러용). 2페이지부터는 클라이언트 `useInfiniteQuery` + `IntersectionObserver`.
- 서버에서 받은 첫 페이지를 `HydrationBoundary`로 넘겨 클라이언트가 중복 요청하지 않게 한다.
- 크롤러를 위해 무한 스크롤과 별개로 `?cursor=` 기반 "다음 페이지" `<a>` 링크를 `<noscript>`가 아닌 일반 링크로 하단에 둔다.

### 재검증 라우트

```ts
// apps/web/app/api/revalidate/route.ts
import { revalidateTag } from 'next/cache';
import { timingSafeEqual } from 'node:crypto';
import { z } from 'zod';

const Body = z.object({
  tags: z.array(z.string().regex(/^(study|user|studies):[\w-]{1,100}$/)).max(10),
});

/** Called by the API worker after public data changes. */
export async function POST(req: Request) {
  const given = Buffer.from(req.headers.get('x-revalidate-secret') ?? '');
  const expected = Buffer.from(process.env.REVALIDATE_SECRET ?? '');
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) {
    return new Response('Unauthorized', { status: 401 });
  }
  const parsed = Body.safeParse(await req.json());
  if (!parsed.success) return new Response('Bad Request', { status: 400 });
  for (const tag of parsed.data.tags) revalidateTag(tag, 'max');
  return Response.json({ revalidated: parsed.data.tags.length });
}
```

## 로그인 영역: 서버 prefetch + CSR

```tsx
// apps/web/src/views/session-room/ui/page.tsx (개요)
export async function SessionRoomPage({ params }: Props) {
  const { id } = await params;
  const qc = new QueryClient();
  const api = await serverApi(); // forwards cookie (03-auth)
  await qc.prefetchQuery({ queryKey: queryKeys.session(id), queryFn: () => api.sessions.get(id) });
  return (
    <HydrationBoundary state={dehydrate(qc)}>
      <SessionRoom sessionId={id} /> {/* "use client": socket, timers, mutations */}
    </HydrationBoundary>
  );
}
```

- `(app)/layout.tsx`는 `/me`를 prefetch해 헤더(아바타·스트릭)를 서버에서 그린다. 401이면 쿠키 삭제 후 `/login`으로 redirect(쿠키는 있는데 세션이 만료된 경우: proxy는 존재만 보므로 여기서 걸러진다).
- QueryClient 기본값: `staleTime: 30_000`, `refetchOnWindowFocus: true`(소켓 끊김 동안의 누락 보완), `retry: 2`(4xx는 재시도 안 함).

## proxy.ts

기획서의 코드에 두 가지를 더한다.

```ts
// apps/web/proxy.ts (추가분)
// 3. Invite links: /i/abc123 → /studies/<slug>?invite=abc123 (rewrite, URL stays short)
if (pathname.startsWith('/i/')) {
  const code = pathname.slice(3);
  if (!/^[A-Za-z0-9]{8}$/.test(code)) return NextResponse.next();
  return NextResponse.rewrite(new URL(`/invite/${code}`, req.url)); // page resolves code → slug (cached)
}

// 4. Landing A/B: sticky variant cookie, rewrite "/" → "/landing/a" | "/landing/b"
if (pathname === '/') {
  const variant = req.cookies.get('kkiri_ab_landing')?.value ?? (Math.random() < 0.5 ? 'a' : 'b');
  const res = NextResponse.rewrite(new URL(`/landing/${variant}`, req.url));
  res.cookies.set('kkiri_ab_landing', variant, { maxAge: 60 * 60 * 24 * 30, sameSite: 'lax' });
  return res;
}
```

- 초대 코드 → slug 변환은 네트워크가 필요하므로 proxy가 아니라 `/invite/[code]` 페이지(캐시)에서 한다. proxy는 형식 검사와 rewrite만 한다.
- matcher에서 `/api`, `/_next`, `/.well-known`, 이미지 확장자를 제외한다.
- 두 랜딩 변형은 모두 정적이라 CDN 캐시가 유지된다. 노출 이벤트는 PostHog로 `landing_variant` 속성과 함께 보낸다.

## SEO

| 항목          | 구현                                                                                                      |
| ------------- | --------------------------------------------------------------------------------------------------------- |
| 메타데이터    | `generateMetadata` (상세·프로필), 루트 `metadata`에 `metadataBase: new URL("https://kkiri.dev")`          |
| OG 이미지     | `app/(public)/studies/[slug]/opengraph-image.tsx` (`ImageResponse`, 제목·태그·일정, 같은 `getStudy` 캐시) |
| sitemap       | `app/sitemap.ts`: `recruiting`·`active` 스터디 slug, `'use cache'` + `cacheTag("studies:sitemap")`        |
| robots        | `app/robots.ts`: `/app`, `/api`, `/login` disallow                                                        |
| 구조화 데이터 | 상세 페이지 JSON-LD `Event`(다음 회차 startDate, `eventAttendanceMode` online/offline, location)          |
| canonical     | 필터 페이지는 `tag`·`region`·`mode` 조합만 canonical, 정렬·커서 파라미터는 제외                           |

## 클라이언트 상태와 소켓

- 서버 상태: TanStack Query(`@kkiri/api-client`의 key·hook 팩토리).
- UI 상태: Zustand. 세션 룸에서만 쓰는 작은 스토어들 — `useConnectionStore`, `useTimerUiStore`(알림음 on/off), `useBoardFilterStore`(내 목표만 보기).
- 소켓: `src/app/providers/socket-provider.tsx`가 `/app` 레이아웃에서 하나만 만든다. 세션 룸 위젯(`widgets/session-board`)이 마운트 시 `room:join`, 언마운트 시 `room:leave`.
- 소켓 이벤트 → 캐시 반영은 `@kkiri/api-client`의 `bindSessionRealtime(socket, queryClient, sessionId)` 하나로 웹·앱이 공유한다.

## 스타일·UI

- Tailwind CSS v4 + 디자인 토큰(CSS 변수)을 `src/shared/ui`에. 컴포넌트는 Radix 기반 headless + 자체 스타일(shadcn/ui 방식으로 복사).
- 다크 모드: `prefers-color-scheme` 기본 + 수동 토글(쿠키).
- 접근성: 목표 체크박스 키보드 조작, 실시간 변경은 `aria-live="polite"` 영역에 요약("민수 님이 목표를 완료했습니다").

## 성능 예산

| 대상                        | 목표                 | 측정                                         |
| --------------------------- | -------------------- | -------------------------------------------- |
| 공개 페이지 Lighthouse 성능 | 90+                  | Lighthouse CI (PR마다 `/`, `/studies`, 상세) |
| LCP                         | ≤ 2.5s               | Lighthouse CI + Vercel Speed Insights        |
| 세션 룸 초기 JS             | ≤ 200KB gzip         | `@next/bundle-analyzer` 결과를 CI에서 비교   |
| 상세 페이지 TTFB            | 캐시 적중 시 ≤ 100ms | 캐시 vs `cacheComponents` 없는 SSR 비교 측정 |

번들 절감 수단: socket.io-client는 세션 룸에서만 동적 import, 날짜 라이브러리는 `@date-fns/tz`만, 아이콘은 개별 import, 히트맵은 SVG 직접 렌더링(차트 라이브러리 없음).

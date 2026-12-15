# 모각코 플랫폼 kkiri 프로젝트 기획서

작성일: 2026-12-15

> 상세 개발 설계는 [`docs/`](docs/README.md)에 있다.

## 개요

kkiri는 개발자들이 "모여서 각자 코딩(모각코)"하면서 서로의 진행 상황을 실시간으로 보는 스터디 운영 플랫폼이다. 웹(Next.js), 앱(React Native), API(NestJS)를 하나의 모노레포로 12주 안에 만들고, 직접 모각코를 운영하며 실사용자를 확보한다.

이 프로젝트 하나로 보여줄 역량은 다음과 같다.

- **렌더링 전략 설계**: SEO가 필요한 공개 페이지와 로그인 뒤 앱 화면을 나눠 SSG·ISR·SSR·CSR을 페이지별로 고른다.
- **실시간 시스템**: WebSocket으로 접속 상태(presence)와 목표 보드를 동기화하고, 낙관적 업데이트와 재연결 복구를 처리한다.
- **코드 재사용 구조**: 웹과 앱이 스키마, API 클라이언트, 도메인 로직을 패키지로 공유한다.
- **모바일 앱 운영**: 푸시 알림, 딥링크, 백그라운드 복귀 처리, 스토어 배포와 OTA 업데이트를 다룬다.
- **LLM 기능의 엔지니어링**: 사용자 개인 API 키(BYOK)의 안전한 보관, 스트리밍 응답, 사용자별 한도, 캐싱, 실패 시 폴백을 갖춘 회고 요약 기능을 만든다.
- **실제 운영 경험**: 쉬는 동안 본인이 모각코를 열어 첫 사용자 그룹이 되고, 수치로 개선 과정을 남긴다.

타깃이 개발자라 면접관이 도메인을 설명 없이 바로 이해하고, 직접 써보기도 쉽다는 점이 이 주제를 고른 이유다.

## 문제 정의와 타깃 사용자

모각코와 스터디는 도구가 흩어져 있어서 진행 기록이 남지 않고, 2\~3주가 지나면 출석이 급격히 떨어진다. 모집은 오픈채팅이나 커뮤니티에서, 일정은 캘린더에서, 진행 공유는 노션이나 디스코드에서 따로 한다.

| 페르소나                       | 상황                                          | 원하는 것                                                      |
| ------------------------------ | --------------------------------------------- | -------------------------------------------------------------- |
| 운영자 (스터디장)              | 5\~10명 스터디를 주 1\~2회 운영               | 모집 페이지, 일정·출석 관리, 멤버별 참여율 확인                |
| 참여자 (이직 준비·휴직 개발자) | 혼자 공부하면 쉽게 늘어짐                     | 오늘 목표 공유, 다른 사람 진행 상황 보며 자극받기, 잔디·스트릭 |
| 탐색자 (비회원)                | 검색으로 "React 스터디", "강남 모각코"를 찾음 | 로그인 없이 모집 글을 보고 바로 신청                           |

핵심 가설은 "오늘의 목표를 공유하고 서로의 진행을 실시간으로 보면 4주 출석 유지율이 오른다"이다. 이 가설은 성공 지표 섹션의 수치로 검증한다.

## 핵심 기능과 우선순위

MVP는 "모집 → 참여 → 오늘 목표 공유 → 체크인"이 한 바퀴 도는 것까지만 6주차 안에 만든다. v1, v2는 실제 사용자 반응을 보고 순서를 바꾼다.

### MVP (1\~6주)

| 기능                    | 설명                                                      | 플랫폼 |
| ----------------------- | --------------------------------------------------------- | ------ |
| GitHub 로그인           | 타깃이 개발자라 GitHub OAuth 하나로 시작                  | 웹·앱  |
| 스터디 개설·모집 페이지 | 공개 URL, 태그(기술 스택·지역·온오프라인), 신청과 승인    | 웹     |
| 세션 일정               | 반복 일정, 캘린더 뷰                                      | 웹·앱  |
| 오늘의 목표 보드        | 세션마다 각자 목표 등록, 완료 체크가 모두에게 실시간 반영 | 웹·앱  |
| 체크인(출석)            | 세션 시간 안에만 가능, 오프라인 모임은 QR                 | 웹·앱  |

### v1 (7\~9주)

| 기능                  | 설명                                           | 플랫폼 |
| --------------------- | ---------------------------------------------- | ------ |
| 접속 상태·공유 타이머 | 지금 집중 중인 멤버 표시, 뽀모도로 타이머 공유 | 웹·앱  |
| 잔디·스트릭           | 개인 활동 히트맵, 연속 참여일                  | 웹·앱  |
| 푸시 알림             | 세션 30분 전, 체크인 마감, 신청 승인 알림      | 앱     |
| AI 회고 요약          | 세션 종료 시 목표·완료 내역으로 회고 초안 생성 | 웹·앱  |

### v2 (여유가 있을 때)

| 기능             | 설명                                                | 플랫폼 |
| ---------------- | --------------------------------------------------- | ------ |
| GitHub 커밋 연동 | 세션 시간 중 커밋을 활동 증빙으로 자동 첨부         | 웹·앱  |
| 활성도 랭킹·추천 | 주간 활성도 순 정렬, 태그 기반 스터디 추천          | 웹     |
| 오프라인 지원    | 연결이 끊긴 상태에서 체크한 목표를 재접속 시 동기화 | 앱     |

## 주요 화면과 사용자 흐름

화면은 검색에 노출되는 공개 영역과 로그인 뒤 앱 영역으로 나뉜다. 이 구분이 그대로 렌더링 전략과 미들웨어 설계의 기준이 된다.

| 화면              | 경로                              | 영역 | 핵심 요소                                        |
| ----------------- | --------------------------------- | ---- | ------------------------------------------------ |
| 랜딩              | `/`                               | 공개 | 서비스 소개, 활성 스터디 미리보기, 가입 버튼     |
| 스터디 탐색       | `/studies?tag=react&region=seoul` | 공개 | 태그·지역·온오프라인 필터, 커서 기반 무한 스크롤 |
| 스터디 상세(모집) | `/studies/[slug]`                 | 공개 | 소개, 일정, 멤버 수, 신청 버튼, OG 이미지        |
| 공개 프로필       | `/u/[username]`                   | 공개 | 잔디 히트맵, 참여 스터디                         |
| 대시보드          | `/app`                            | 앱   | 내 스터디, 다가오는 세션, 오늘 체크인 여부       |
| 세션 룸           | `/app/sessions/[id]`              | 앱   | 오늘의 목표 보드, 접속자, 공유 타이머, 체크인    |
| 회고              | `/app/sessions/[id]/retro`        | 앱   | AI 회고 초안, 수정 후 저장                       |
| 스터디 관리       | `/app/studies/[id]/manage`        | 앱   | 신청 승인, 일정 편집, 멤버별 출석률              |

핵심 흐름은 다음 순서로 이어진다.

1. 탐색자가 구글에서 "React 모각코"를 검색해 스터디 상세 페이지로 들어온다.
2. 신청을 누르면 로그인 화면으로 이동하고, GitHub 로그인 후 원래 페이지로 돌아온다.
3. 운영자가 승인하면 참여자에게 푸시 알림이 간다.
4. 세션 30분 전 알림을 탭하면 앱의 세션 룸이 바로 열리고, 체크인한다.
5. 오늘의 목표를 등록하면 다른 멤버 화면에 즉시 나타난다.
6. 완료를 체크하며 진행하고, 세션이 끝나면 AI 회고 초안을 다듬어 저장한다.
7. 저장과 동시에 잔디와 스트릭이 갱신된다.

## 기술 스택과 선택 이유

API는 Next.js Route Handler 대신 별도 NestJS 서버로 둔다. 앱도 같은 API를 쓰고, WebSocket 서버가 계속 떠 있어야 하며, 백엔드 설계 역량을 따로 보여줄 수 있기 때문이다.

| 영역             | 선택                                          | 이유                                                                                         |
| ---------------- | --------------------------------------------- | -------------------------------------------------------------------------------------------- |
| 모노레포         | pnpm workspace + Turborepo                    | 웹·앱·API가 타입과 로직을 공유하고, 빌드 캐시로 CI 시간을 줄인다                             |
| 웹               | Next.js 16 (App Router) + TypeScript          | 공개 페이지 SEO가 필수이고, 페이지별로 렌더링 방식을 고를 수 있다                            |
| 앱               | React Native (Expo + Expo Router)             | React 경험을 그대로 쓰고, EAS로 스토어 빌드와 OTA 업데이트, 푸시 알림을 한 번에 해결한다     |
| 서버 상태        | TanStack Query                                | 캐싱, 낙관적 업데이트, 무효화를 웹과 앱에서 같은 방식으로 다룬다                             |
| 클라이언트 상태  | Zustand                                       | 세션 룸 UI 상태처럼 작은 전역 상태만 가볍게 관리한다                                         |
| 검증·타입        | Zod                                           | 스키마 하나로 API 요청 검증과 프론트 타입 추론을 동시에 한다                                 |
| API 서버         | NestJS                                        | 모듈 구조, WebSocket Gateway, 가드·인터셉터로 계층이 분명한 백엔드를 만든다                  |
| DB               | PostgreSQL + Prisma                           | 스터디-멤버-세션처럼 관계가 분명한 데이터, 마이그레이션 이력 관리                            |
| 캐시·실시간 보조 | Redis                                         | 소켓 서버 간 Pub/Sub, 접속 상태, rate limit, 랭킹을 맡는다                                   |
| 실시간 통신      | Socket.IO + Redis adapter                     | 재연결과 룸 개념이 내장되어 있고, 서버를 여러 대로 늘려도 같은 룸에 전달된다                 |
| 예약 작업        | BullMQ                                        | 세션 30분 전 푸시처럼 정해진 시각에 실행할 작업을 큐로 처리한다                              |
| AI               | LLM API (스트리밍, 사용자 개인 키)            | 회고 요약. 사용자가 등록한 본인 키를 암호화 저장해 서버에서 호출, provider는 어댑터로 추상화 |
| 배포             | 웹 Vercel, API·DB·Redis는 Railway 또는 Fly.io | 무료·저가 플랜으로 운영 가능하다                                                             |
| 품질             | Vitest, Playwright, GitHub Actions, Sentry    | 단위·E2E 테스트, CI, 에러 모니터링                                                           |

## 시스템 아키텍처

웹과 앱은 같은 NestJS API를 쓰고, 실시간은 Redis가 묶는다.

```mermaid
flowchart TB
  web["웹 · Next.js 16 (Vercel)<br/>공개 페이지 SSG·ISR·SSR, 로그인 영역 CSR<br/>proxy.ts 로그인 가드"]
  app["앱 · React Native (Expo)<br/>푸시 수신, 딥링크, 복귀 시 소켓 재연결<br/>토큰은 SecureStore, 배포는 EAS"]

  subgraph api["API 서버 · NestJS (Railway 또는 Fly.io)"]
    rest["REST 모듈<br/>스터디·세션·목표 CRUD<br/>Zod 검증, 커서 페이지네이션"]
    gw["WebSocket Gateway<br/>세션별 룸, version 부여<br/>presence heartbeat 20초"]
    auth["Auth · AI 모듈<br/>GitHub OAuth, 세션 쿠키<br/>LLM 스트리밍, 사용자 키 암호화"]
  end

  pg[("PostgreSQL (Prisma)<br/>스터디·세션·출석·목표<br/>잔디·스트릭 집계")]
  redis[("Redis<br/>소켓 Pub/Sub (Redis adapter)<br/>presence·랭킹·rate limit")]
  ext["외부 API<br/>GitHub OAuth, LLM API(사용자 키)"]
  worker["BullMQ 워커<br/>세션 30분 전 알림 예약"]
  push["Expo Push 서비스<br/>APNs·FCM으로 앱에 전달"]

  web -->|REST · 소켓| api
  app -->|REST · 소켓| api
  rest -.->|재검증 요청| web
  rest --> pg
  gw --> redis
  auth --> ext
  redis -->|지연 작업 등록| worker
  worker --> push
  push -.-> app
```

실선은 요청 방향이고, 점선은 스터디가 수정될 때 API가 웹에 캐시를 비우라고 알리는 재검증 호출이다. 실제로는 REST와 Gateway 모두 PostgreSQL과 Redis를 함께 쓰며, 그림에는 대표 경로만 표시했다.

## 모노레포와 FSD 폴더 구조

공유 기준은 하나다. UI가 없는 코드(스키마, API 클라이언트, 도메인 로직)는 `packages/`로 빼고, UI는 각 앱의 FSD 계층 안에 둔다. 웹은 DOM, 앱은 RN 컴포넌트라 UI까지 억지로 공유하면 오히려 복잡해진다.

```text
kkiri/
├─ apps/
│  ├─ web/          # Next.js 16
│  ├─ mobile/       # Expo (React Native)
│  └─ api/          # NestJS (REST + WebSocket gateway)
├─ packages/
│  ├─ schema/       # Zod schemas + inferred types (single source of truth)
│  ├─ api-client/   # typed fetch client + TanStack Query key/hook factories
│  ├─ domain/       # pure business logic: streak calc, session status, permissions
│  ├─ realtime/     # socket event names and payload types shared by api/web/mobile
│  └─ config/       # shared tsconfig, eslint, prettier presets
├─ turbo.json
└─ pnpm-workspace.yaml
```

### 웹 (Next.js + FSD)

Next.js의 `app/`은 라우팅 전용으로 얇게 두고, 실제 화면은 `src/`의 FSD 계층에서 만든다. FSD의 `pages` 계층은 Next.js의 `pages` 라우터와 이름이 겹쳐서 `views`로 바꿔 부른다.

```text
apps/web/
├─ app/                                  # Next.js routing only (thin files)
│  ├─ (public)/studies/[slug]/page.tsx   # re-exports src/views/study-detail
│  ├─ (app)/app/sessions/[id]/page.tsx   # re-exports src/views/session-room
│  └─ layout.tsx
├─ proxy.ts                              # request interception (was middleware.ts)
└─ src/
   ├─ app/        # providers (QueryClient, socket, theme), global styles
   ├─ views/      # FSD "pages" layer, renamed to avoid clashing with Next.js
   ├─ widgets/    # session-board, study-card-list, contribution-heatmap
   ├─ features/   # check-in, add-goal, toggle-goal, apply-study, summarize-retro
   ├─ entities/   # study, session, goal, user (model + ui + api segments)
   └─ shared/     # ui kit, lib, config, api instance
```

### 앱 (Expo + FSD)

Expo Router도 `app/` 폴더 구조가 곧 화면 경로다. 웹과 같은 방식으로 `app/`은 라우팅만 하고, `src/`에 같은 FSD 계층을 둔다. 그래서 `features/toggle-goal` 같은 슬라이스 이름이 웹과 앱에서 1:1로 대응해 찾기 쉽다.

```text
apps/mobile/
├─ app/                         # Expo Router: file = screen
│  ├─ (tabs)/index.tsx          # dashboard
│  ├─ sessions/[id].tsx         # session room, also the deep link target
│  └─ _layout.tsx               # providers, auth gate, notification listener
└─ src/
   ├─ app/  views/  widgets/  features/  entities/  shared/
   └─ shared/lib/secure-token.ts  # token storage via expo-secure-store
```

FSD 의존 규칙(상위 계층만 하위 계층을 import)은 `eslint-plugin-boundaries` 같은 린트 규칙으로 강제한다. 규칙을 사람이 지키는 대신 CI가 막아 준다는 점도 포트폴리오 포인트가 된다.

## Next.js 렌더링 전략과 proxy(구 middleware)

공개 페이지는 서버에서 HTML을 만들어 검색 엔진이 읽게 하고, 로그인 뒤 화면은 클라이언트에서 실시간으로 그린다. 탐색자가 검색으로 들어와야 서비스가 커지기 때문에, 이 구분이 이 프로젝트의 핵심 설계 포인트다.

### 렌더링 방식 한눈에 보기

- **SSG**: 빌드할 때 HTML을 한 번 만든다. 가장 빠르지만 데이터가 바뀌면 다시 빌드해야 한다.
- **SSR**: 요청이 올 때마다 서버에서 HTML을 만든다. 항상 최신이지만 서버 비용과 첫 응답 시간(TTFB)이 늘어난다.
- **ISR(캐시 + 재검증)**: 만들어 둔 HTML을 캐시해 두고, 정해진 시간이 지나거나 데이터가 바뀌었다는 신호가 오면 그 페이지만 다시 만든다.
- **CSR**: 브라우저에서 JS로 그린다. 상호작용에 강하지만 크롤러가 빈 HTML을 볼 수 있어 SEO에 불리하다.

### 페이지별 선택

| 페이지                 | 방식                                     | 이유                                                                          |
| ---------------------- | ---------------------------------------- | ----------------------------------------------------------------------------- |
| `/` 랜딩               | SSG                                      | 내용이 거의 바뀌지 않아 CDN에서 바로 내려주는 게 가장 빠르다                  |
| `/studies` 탐색        | SSR                                      | 필터 조합이 무한해 미리 만들 수 없고, 검색 엔진이 목록을 읽어야 한다          |
| `/studies/[slug]` 상세 | ISR (캐시 + 수정 시 즉시 재검증)         | SEO 핵심 페이지. 요청마다 SSR은 낭비라서, 스터디 정보가 바뀔 때만 다시 만든다 |
| `/u/[username]` 프로필 | ISR (1시간 주기)                         | 공유용 공개 페이지이고 잔디는 하루 단위로만 바뀐다                            |
| `/app/**` 로그인 영역  | 서버에서 레이아웃·초기 데이터 + 이후 CSR | 검색 노출이 필요 없고, 소켓으로 실시간 갱신되는 화면이다                      |

### ISR 구현 (Next.js 16, Cache Components 기준)

Next.js 16에서는 `next.config.ts`에 `cacheComponents: true`를 켜고, `'use cache'` + `cacheLife` + `cacheTag`로 캐시를 선언한다. 스터디를 수정하면 NestJS가 웹의 재검증 엔드포인트를 호출하고, 그 페이지만 새로 만들어진다.

```ts
// src/entities/study/api/get-study.ts
import { cacheLife, cacheTag } from 'next/cache';
import type { Study } from '@kkiri/schema';

/**
 * Fetches a public study for the detail page.
 * Cached until the API tells us the study changed (see revalidate route).
 * @param slug - URL-safe study identifier
 */
export async function getStudy(slug: string): Promise<Study> {
  'use cache';
  cacheLife('days'); // fallback: refresh at least daily
  cacheTag(`study:${slug}`); // lets us invalidate exactly this study
  const res = await fetch(`${process.env.API_URL}/studies/${slug}`);
  if (!res.ok) throw new Error(`Failed to load study ${slug}`);
  return res.json();
}
```

```ts
// app/api/revalidate/route.ts
import { revalidateTag } from 'next/cache';
import type { NextRequest } from 'next/server';

/**
 * Called by the NestJS API after a study is updated.
 * Marks the cached page stale; the next visit regenerates it (stale-while-revalidate).
 */
export async function POST(req: NextRequest) {
  if (req.headers.get('x-revalidate-secret') !== process.env.REVALIDATE_SECRET) {
    return new Response('Unauthorized', { status: 401 });
  }
  const { slug } = (await req.json()) as { slug: string };
  revalidateTag(`study:${slug}`, 'max');
  return Response.json({ revalidated: true });
}
```

상세 페이지의 `generateMetadata`에서는 같은 `getStudy`를 호출해 스터디별 제목, 설명, OG 이미지를 만든다. 같은 캐시를 쓰므로 API를 두 번 부르지 않는다.

### proxy가 하는 일과 이유

Next.js 16부터 middleware는 proxy로 이름이 바뀌었다. 파일은 `proxy.ts`, 함수 이름은 `proxy`이고 동작은 같다. 페이지가 렌더링되기 전에 요청을 가로채는 얇은 계층이라, 아래 일에만 쓴다.

1. **로그인 가드**: `/app/**`에 세션 쿠키가 없으면 `/login?next=원래경로`로 보낸다. 렌더링 전에 막으므로 보호된 화면이 잠깐 보였다 사라지는 깜빡임이 없다.
2. **반대 방향 리다이렉트**: 이미 로그인한 사용자가 `/login`에 오면 `/app`으로 보낸다.
3. **초대 링크**: `/i/[code]`를 해당 스터디 페이지로 rewrite해 URL은 짧게 유지한다.
4. **A/B 테스트**: 랜딩 문구 두 가지를 쿠키로 사용자마다 고정하고 rewrite로 나눠 보여준다.

proxy는 매칭되는 모든 요청마다 실행되므로 가볍게 유지하는 것이 핵심이다. DB를 조회하지 않고 쿠키 존재 여부만 확인하며, 정적 파일은 `matcher`로 제외한다. "이 스터디의 멤버인가" 같은 실제 권한 확인은 API가 맡는다.

```ts
// apps/web/proxy.ts
import { NextResponse, type NextRequest } from 'next/server';

/** Path prefix that requires an authenticated session. */
const PROTECTED_PREFIX = '/app';
const SESSION_COOKIE = 'kkiri_session';

/**
 * Runs before rendering on every matched request.
 * Keep it cheap: cookie presence only, no DB or network calls.
 * Fine-grained authorization (e.g. study membership) is enforced by the API.
 */
export function proxy(req: NextRequest) {
  const { pathname, search } = req.nextUrl;
  const hasSession = req.cookies.has(SESSION_COOKIE);

  if (pathname.startsWith(PROTECTED_PREFIX) && !hasSession) {
    const loginUrl = new URL('/login', req.url);
    loginUrl.searchParams.set('next', pathname + search); // return here after login
    return NextResponse.redirect(loginUrl);
  }

  if (pathname === '/login' && hasSession) {
    return NextResponse.redirect(new URL(PROTECTED_PREFIX, req.url));
  }

  return NextResponse.next();
}

/** Skip static assets so the proxy does not run for every file. */
export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|.*\\.(?:png|jpg|svg|webp)$).*)'],
};
```

로그인 후 `next` 값으로 돌아갈 때는 `/`로 시작하고 `//`로 시작하지 않는 내부 경로만 허용한다. 이걸 빠뜨리면 외부 사이트로 보내는 오픈 리다이렉트 취약점이 생긴다.

## 데이터 모델

핵심 축은 User–Membership–Study–Session이고, 출석·목표·회고가 Session 아래에 붙는다. 잔디와 스트릭은 조회가 잦아서 원본 기록을 매번 집계하지 않고 별도 테이블에 미리 쌓아 둔다.

| 엔티티        | 주요 필드                                                                              | 관계·제약                                          |
| ------------- | -------------------------------------------------------------------------------------- | -------------------------------------------------- |
| User          | id, githubId, username, avatarUrl, timezone                                            | Membership 1:N                                     |
| Study         | id, slug, title, description, tags\[\], mode(online/offline), region, capacity, status | Membership·Session 1:N, slug unique                |
| Membership    | userId, studyId, role(owner/member), status(pending/approved)                          | User–Study N:M 연결, (userId, studyId) unique      |
| Session       | id, studyId, startsAt, endsAt, recurrenceId                                            | CheckIn·Goal·Retro 1:N, (studyId, startsAt) 인덱스 |
| CheckIn       | sessionId, userId, checkedAt, method(button/qr)                                        | (sessionId, userId) unique: 중복 체크인 방지       |
| Goal          | id, sessionId, userId, content, doneAt, position, version                              | (sessionId, version) 인덱스: 재연결 시 변경분 조회 |
| Retro         | sessionId, userId, content, aiDraft                                                    | (sessionId, userId) unique                         |
| DailyActivity | userId, date, count                                                                    | (userId, date) unique: 잔디용 집계                 |
| UserStreak    | userId, current, longest, lastActiveDate                                               | userId PK: 스트릭 O(1) 갱신용                      |
| PushToken     | userId, expoToken, platform                                                            | 한 사용자가 여러 기기를 가질 수 있음               |

인덱스 설계 메모:

- `Study.tags`에는 GIN 인덱스를 걸어 태그 필터를 빠르게 한다.
- 탐색 목록은 `(createdAt, id)` 복합 인덱스로 커서 페이지네이션을 한다.
- 시간은 모두 UTC로 저장하고, "오늘"의 기준은 User.timezone으로 계산한다.

## 핵심 기술 챌린지와 최적화 포인트

면접에서 깊게 이야기할 수 있는 지점은 아래 여섯 가지다. 각 항목마다 목표 수치를 정해 두고, 달성 여부를 README에 기록한다.

### 1. 실시간 목표 보드 동기화

- 세션마다 Socket.IO 룸 `session:{id}`를 만들고, 이벤트 이름과 페이로드 타입은 `packages/realtime`에서 공유한다.
- **낙관적 업데이트**: 체크하면 화면에 먼저 반영하고, 서버 응답이 실패하면 TanStack Query의 `onMutate`/`onError`로 되돌린다.
- **순서 보장**: 서버가 세션별로 계속 증가하는 `version`을 붙이고, 클라이언트는 자기가 가진 것보다 작은 version을 무시한다.
- **재연결 복구(delta sync)**: 끊겼다 다시 붙으면 마지막 version 이후 변경분만 받는다. 전체를 다시 받는 것보다 전송량이 훨씬 적다.
- **수평 확장**: Redis adapter를 쓰면 소켓 서버가 여러 대여도 같은 룸에 이벤트가 전달된다.
- 목표: 다른 멤버 화면 반영까지 p95 200ms 이하.

### 2. 접속 상태(presence)

- 사용자마다 TTL 키를 두고 키를 스캔하면 접속자 수에 비례해 느려진다. 대신 세션마다 Redis sorted set 하나를 둔다(score = 마지막 heartbeat 시각).
- 20초마다 heartbeat: `ZADD` O(log N).
- 끊긴 사용자 정리: `ZREMRANGEBYSCORE` O(log N + M), M은 지운 개수.
- 접속자 수: `ZCARD` O(1).

### 3. 스트릭과 잔디

- 스트릭을 매번 전체 기록을 훑어 O(n)으로 계산하지 않는다. 체크인할 때 `UserStreak` 한 행만 O(1)로 갱신한다.
- 규칙: lastActiveDate가 어제면 current + 1, 오늘이면 그대로, 그 외에는 1로 리셋. 날짜는 사용자 타임존 기준이다.
- 이 규칙은 순수 함수로 `packages/domain`에 두고, 타임존 경계 케이스까지 단위 테스트한다.
- 잔디는 `DailyActivity`를 upsert하고, 1년치 조회는 (userId, date) 인덱스 범위 스캔 최대 366행이다.

### 4. 탐색 목록과 랭킹

- offset 페이지네이션은 뒤 페이지로 갈수록 건너뛴 행을 모두 읽는다. 커서 방식은 인덱스에서 바로 다음 위치를 찾아 O(log n + k)로 일정하다.
- 주간 활성도 랭킹은 Redis sorted set으로: 체크인 시 `ZINCRBY` O(log N), 상위 20개 `ZREVRANGE` O(log N + 20).
- 목표: 탐색 API p95 100ms 이하 (스터디 1만 건 시드 데이터 기준).

### 5. AI 회고 요약

- 사용자가 등록한 **본인 API 키(BYOK)**로 서버에서 LLM을 호출한다. 서비스는 LLM 비용을 부담하지 않는다.
- 키는 서버에 봉투 암호화(AES-256-GCM)로 저장하고, 응답·로그·에러 모니터링에 원문이 남지 않게 한다.
- provider는 어댑터로 추상화해 Anthropic·OpenAI 중 사용자가 고른다. 프롬프트에는 요청자 본인의 목표만 넣는다.
- 응답을 스트리밍(SSE)으로 내려 첫 글자가 빨리 보이게 한다.
- 남용 방지: 사용자당 분·일 호출 한도(사용자가 일일 상한 조정 가능), 같은 입력은 사용자별 해시 캐싱, 입력 길이 제한.
- 키가 없거나 실패하면 템플릿 기반 회고로 폴백해 기능이 멈추지 않게 한다.
- 상세 설계: `docs/10-ai-retro.md`, `docs/adr/0003-ai-byok.md`.

### 6. 앱에서만 생기는 문제 (React Native)

웹과 달리 앱은 운영체제가 앱을 멈추거나 종료할 수 있고, 포그라운드·백그라운드 전환을 직접 처리해야 한다. 아래가 이 프로젝트에서 부딪히게 될 지점이다.

- **푸시 알림**: Expo Notifications로 기기 토큰을 받아 API에 저장한다. 세션 30분 전에 BullMQ 지연 작업이 Expo Push 서비스를 호출한다. iOS는 권한을 한 번 거절하면 다시 묻기 어려워서, 첫 스터디 가입 직후처럼 이유가 분명한 시점에 요청한다.
- **백그라운드 복귀**: 앱이 백그라운드로 가면 소켓이 끊긴다. `AppState`가 다시 `active`가 될 때 재연결하고 delta sync로 빠진 변경분을 채운다.
- **딥링크**: 푸시를 탭하면 `kkiri://sessions/123`으로 열리고, Expo Router가 파일 경로와 같은 화면으로 보낸다. 웹 링크(iOS Universal Links, Android App Links)도 같은 경로 규칙을 쓴다.
- **토큰 저장**: 로그인 토큰은 `expo-secure-store`(iOS Keychain, Android Keystore)에 둔다. AsyncStorage는 암호화되지 않아 토큰 저장에 쓰지 않는다.
- **배포**: EAS Build로 스토어용 빌드를 만들고, JS만 바뀐 수정은 EAS Update(OTA)로 심사 없이 바로 배포한다. 네이티브 모듈을 추가하면 다시 빌드와 심사가 필요하다.
- **리스트 성능**: 긴 목록은 `FlatList` 대신 FlashList로 셀을 재활용해 스크롤 끊김을 줄인다.

### 웹 성능 목표

공개 페이지 Lighthouse 성능 90점 이상, LCP 2.5초 이하, 세션 룸 초기 JS 200KB(gzip) 이하를 목표로 한다. 번들 크기는 CI에서 PR마다 측정해 늘어나면 경고한다.

## 12주 로드맵

6주차에 MVP로 내 모각코를 돌리는 것이 첫 관문이다.

```mermaid
gantt
  title kkiri 12주 로드맵
  dateFormat  X
  axisFormat  %s주
  section 기반 다지기
  모노레포·CI, DB, 로그인      :p1, 0, 2
  section MVP
  모집 ISR, 신청·승인, 체크인, 실시간 보드 :p2, after p1, 4
  6주차 관문 · 내 모각코 운영 시작 :milestone, m1, 6, 0
  section 앱과 v1
  Expo 앱, 푸시, presence, 잔디, AI 회고 :p3, after p2, 3
  9주차 관문 · 앱 테스트 배포 :milestone, m2, 9, 0
  section 안정화·정리
  성능 측정, E2E, README, 블로그 :p4, after p3, 3
  12주차 관문 · README·데모 완성 :milestone, m3, 12, 0
```

### 주차별 체크리스트

**1~2주 · 기반 다지기**

- [ ] pnpm workspace + Turborepo 모노레포 생성 (`apps/web`, `apps/mobile`, `apps/api`, `packages/*`)
- [ ] `packages/config`에 tsconfig·eslint·prettier 공통 설정, FSD 경계 린트 규칙
- [ ] GitHub Actions CI: lint, typecheck, test, Turborepo 캐시
- [ ] Prisma 스키마 작성, 첫 마이그레이션, 시드 데이터 스크립트
- [ ] GitHub OAuth 로그인 (API) + 세션 쿠키 발급
- [ ] 웹 `proxy.ts` 로그인 가드, `shared/ui` 기본 컴포넌트와 디자인 토큰

**3~6주 · MVP**

- [ ] 스터디 개설·수정 API, `packages/schema`에 Zod 스키마
- [ ] 스터디 상세 페이지 ISR(`'use cache'` + `cacheTag`), on-demand 재검증 라우트
- [ ] 스터디 탐색 페이지 SSR + 커서 페이지네이션 + 태그 GIN 인덱스
- [ ] 신청·승인 흐름, 스터디 관리 화면
- [ ] 세션 일정(반복 포함), 체크인 API와 중복 방지 unique 제약
- [ ] WebSocket Gateway, 목표 보드 실시간 동기화(version + delta sync)
- [ ] 목표 추가·완료의 낙관적 업데이트와 롤백
- [ ] 6주차 관문: 내 모각코를 kkiri로 옮겨 실제 운영 시작

**7~9주 · 앱과 v1**

- [ ] Expo 앱: 로그인, 대시보드, 세션 룸, 체크인
- [ ] SecureStore 토큰 저장, AppState 복귀 시 재연결
- [ ] 푸시 토큰 등록, BullMQ 지연 작업으로 세션 30분 전 알림
- [ ] 딥링크(`kkiri://sessions/:id`)와 Universal Links / App Links
- [ ] presence(sorted set)와 공유 타이머
- [ ] 스트릭 O(1) 증분 갱신(`packages/domain`, 타임존 테스트 포함), 잔디 히트맵
- [ ] AI 회고 요약: 사용자 키 등록·암호화 저장, SSE 스트리밍, 호출 한도, 캐싱, 템플릿 폴백
- [ ] 9주차 관문: TestFlight·Play 내부 테스트 배포, 외부 스터디 3팀 섭외

**10~12주 · 안정화·정리**

- [ ] 소켓 부하 테스트와 반영 지연 p95 측정
- [ ] Lighthouse·번들 크기 CI 측정, 공개 페이지 최적화
- [ ] Playwright E2E로 핵심 흐름(모집 → 신청 → 체크인 → 목표) 보강
- [ ] Sentry, 퍼널 이벤트 수집, 성공 지표 정리
- [ ] README: 아키텍처, 기술 선택 이유, 측정 수치
- [ ] 개발 회고 블로그 글, 데모 영상
- [ ] 12주차 관문: 포트폴리오 공개

관문을 통과하지 못하면 다음 단계로 넘어가기 전에 리스크 섹션의 기준대로 범위를 줄인다. 9주차 관문은 앱 내부 테스트 배포와 외부 스터디 3팀 섭외를 함께 본다. 매주 금요일에는 그 주 회고를 짧게 남겨 블로그 재료로 쓴다.

## 출시, 운영, 사용자 확보

첫 사용자는 본인이 직접 여는 모각코다. 남이 쓰기 전에 내가 매주 쓰면서(dogfooding) 불편한 점을 먼저 찾고 고친다.

1. **3주차**: 주 2회 온라인 모각코를 개설한다. 휴직·이직 준비 중인 지인과 개발 커뮤니티(개발자 디스코드, 오픈채팅, 커뮤니티 게시판)에 모집 글을 올리고, 초기에는 외부 도구로 운영해도 된다.
2. **6주차**: 모임을 kkiri로 옮긴다. 매 세션 끝에 문항 3개짜리 피드백 폼을 받는다.
3. **8주차**: 다른 스터디 운영자 3팀을 직접 섭외한다. 무료로 쓰는 대신 격주 피드백을 조건으로 한다.
4. **9주차**: 앱을 TestFlight와 Google Play 내부 테스트로 배포하고, 참여자들에게 설치 링크를 돌린다.
5. **10\~12주차**: 매주 개발 회고 글을 올려 검색·커뮤니티 유입을 만든다. 이 글들이 그대로 포트폴리오 부록이 된다.

운영 기준:

- **측정**: Sentry로 에러를, 제품 분석 도구(PostHog 등 무료 플랜)로 "상세 방문 → 신청 → 첫 체크인" 퍼널을 본다.
- **비용**: 무료·저가 플랜 중심으로 운영한다. AI 회고는 사용자 개인 키로 호출하므로 LLM 비용은 서비스가 부담하지 않는다.
- **개인정보**: GitHub 기본 프로필만 수집하고, 탈퇴 시 개인 데이터를 삭제한다. 스토어 심사를 위해 개인정보 처리방침 페이지를 만든다.

## 성공 지표와 이력서 문장

12주차 끝에 아래 수치를 측정해 README 맨 위에 올린다. 목표에 못 미쳐도 원인과 대응을 설명할 수 있으면 그 자체가 좋은 면접 소재다.

| 지표             | 12주차 목표                                  | 측정 방법                                  |
| ---------------- | -------------------------------------------- | ------------------------------------------ |
| 활성 스터디      | 5팀 이상                                     | 최근 2주 안에 세션이 열린 스터디 수        |
| 누적 가입자      | 50명 이상                                    | DB 집계                                    |
| 4주 출석 유지율  | 60% 이상                                     | 가입 후 4주차에도 체크인한 비율            |
| 실시간 반영 지연 | p95 200ms 이하                               | 클라이언트 수신 시각 − 서버 발송 시각 로그 |
| 공개 페이지 성능 | Lighthouse 90점 이상                         | CI의 Lighthouse 측정                       |
| 검색 유입        | 스터디 상세 페이지 색인, 자연 검색 유입 발생 | Google Search Console                      |

이력서에는 "무엇을 했다"보다 "왜, 어떻게, 그 결과 얼마"로 쓴다. X, Y는 실제 측정값으로 채운다.

- Next.js 페이지별 렌더링 전략(캐시 + 온디맨드 재검증)을 설계해 스터디 상세 페이지 TTFB를 SSR 대비 X% 줄이고, 검색 유입 Y건을 확보
- Socket.IO + Redis adapter로 실시간 목표 보드를 구현하고, version 기반 delta sync로 재연결 전송량을 X% 절감 (반영 지연 p95 Yms)
- pnpm·Turborepo 모노레포로 웹·앱이 스키마·API 클라이언트·도메인 로직을 공유하도록 설계, 원격 캐시로 CI 시간 X% 단축
- 스트릭 계산을 전체 스캔 O(n)에서 증분 갱신 O(1)로 바꿔 체크인 API p95를 X ms에서 Y ms로 개선
- 직접 운영한 모각코를 포함해 N개 스터디, M명이 사용. 피드백 기반 개선으로 4주 유지율을 A%에서 B%로 향상

## 리스크와 범위 조정 기준

"모집 → 참여 → 목표 공유 → 체크인" 한 바퀴는 어떤 경우에도 자르지 않는다. 그 밖의 기능은 모두 밀거나 빼도 되는 후보다.

| 리스크              | 알아차리는 신호              | 대응                                                                      |
| ------------------- | ---------------------------- | ------------------------------------------------------------------------- |
| 범위 과다           | 6주차에 MVP 미완성           | AI 회고와 presence를 v2로 미루고, 앱은 체크인과 푸시만 만든다             |
| 사용자 확보 실패    | 8주차 활성 스터디 2팀 미만   | 본인 스터디 운영 데이터로 사례를 쓰고, 기술 포인트 중심으로 서술을 바꾼다 |
| 앱 스토어 심사 지연 | iOS 리젝                     | TestFlight·Play 내부 테스트 링크로 데모하고, 수정은 OTA로 내보낸다        |
| 인프라 비용         | 무료 플랜 초과               | 소켓 서버 1대, 관리형 Redis 최소 플랜 (LLM은 사용자 키라 해당 없음)       |
| 레퍼런스 변경       | Next.js·Expo 메이저 업데이트 | 1주차에 버전을 고정하고, 업그레이드는 12주 이후로 미룬다                  |
| 번아웃·시간 부족    | 주간 목표 2주 연속 미달      | 매주 금요일 회고로 다음 주 범위를 줄인다                                  |

## 참고 자료

- [Next.js: middleware에서 proxy로 이름 변경](https://nextjs.org/docs/messages/middleware-to-proxy)
- [Next.js: proxy.ts 파일 규칙](https://nextjs.org/docs/app/api-reference/file-conventions/proxy)
- [Next.js: revalidateTag](https://nextjs.org/docs/app/api-reference/functions/revalidateTag)

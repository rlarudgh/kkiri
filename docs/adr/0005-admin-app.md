# ADR-0005: 관리자 콘솔을 별도 앱(`apps/admin`)으로 분리

- 상태: 채택
- 날짜: 2026-12-18

## 맥락

운영자가 서비스 현황을 보고, 스터디를 숨기고, 사용자를 정지할 화면이 필요하다. 사용자용 웹(`apps/web`) 안의 `/app/admin`에 두는 방법과 별도 앱으로 분리하는 방법이 있었다.

## 결정

보안을 우선해 별도 Next 앱 `apps/admin`(로컬 :3001)으로 분리한다. 단, 분리 때문에 사용자용 웹 쪽 공격면이 넓어지지 않게 한다.

- 쿠키를 공유하지 않는다. 콘솔 세션은 콘솔 도메인의 httpOnly 쿠키 `kkiri_admin_session`에만 있다.
- 콘솔 브라우저는 API를 직접 부르지 않는다. 서버 컴포넌트와 Server Action이 Bearer로 부르므로 API CORS·CSRF 허용 출처는 `WEB_ORIGIN` 하나로 유지한다.
- 로그인은 앱용 1회용 code + PKCE 흐름을 재사용한다. 관리자가 아니면 API가 세션을 발급하지 않는다.
- `/admin/**`은 `platform: admin` 세션만 받는다(8시간, 연장 없음). role은 매 요청 DB에서 확인한다.
- UI 원시 컴포넌트와 디자인 토큰은 `packages/ui`(`@kkiri/ui`)로 옮겨 두 앱이 함께 쓴다.

## 결과

- 관리자 코드가 사용자용 웹 번들·배포에 들어가지 않는다.
- 비용: 앱 하나(설정·빌드·배포)가 늘고, 공용 UI 패키지를 유지해야 한다.
- 배포(후속, ADR-0004와 함께 결정):
  - 콘솔을 별도 Vercel 프로젝트(예: `admin.kkiri.dev`)로 두고 Deployment Protection 또는 Cloudflare Access로 네트워크 단에서 한 번 더 막는다.
  - 운영 API에는 `ADMIN_ORIGIN`을 설정한다. 설정하지 않으면 관리자 로그인이 꺼진다.

import Link from 'next/link';
import { Suspense } from 'react';
import { LogoutButton } from '@/features/auth';
import { sessionToken } from '@/shared/api/server';
import { buttonClass } from '@/shared/ui';
import { NavLink } from './nav-link';

export function Logo() {
  return (
    <Link href="/" className="text-[20px] font-extrabold tracking-[-0.04em] text-ink">
      kkiri<span className="text-brand-600">.</span>
    </Link>
  );
}

function FindStudiesLink() {
  return (
    <NavLink href="/studies" className="hidden sm:block">
      스터디 찾기
    </NavLink>
  );
}

/** Navigation (find / my studies) and account actions, split by a divider. */
async function HeaderActions() {
  const loggedIn = Boolean(await sessionToken());
  return (
    <>
      <nav aria-label="주요 메뉴" className="flex items-center gap-1">
        <FindStudiesLink />
        {loggedIn ? <NavLink href="/app/studies">내 스터디</NavLink> : null}
      </nav>
      <span aria-hidden className={`h-5 w-px bg-line ${loggedIn ? 'block' : 'hidden sm:block'}`} />
      <div className="flex items-center gap-2">
        {loggedIn ? (
          <>
            <Link href="/app" className={buttonClass('secondary', 'sm')}>
              내 대시보드
            </Link>
            <LogoutButton />
          </>
        ) : (
          <>
            <Link href="/login" className={buttonClass('ghost', 'sm')}>
              로그인
            </Link>
            <Link href="/app/studies/new" className={buttonClass('primary', 'sm')}>
              모각코 열기
            </Link>
          </>
        )}
      </div>
    </>
  );
}

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-30 border-b border-line bg-white">
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-8 px-5 sm:px-8">
        <Logo />
        <div className="ml-auto flex items-center gap-3">
          <Suspense
            fallback={
              // Static placeholder: NavLink reads the pathname, which needs a Suspense boundary.
              <Link
                href="/studies"
                className="hidden rounded-lg px-3 py-1.5 text-sm font-medium text-ink-soft sm:block"
              >
                스터디 찾기
              </Link>
            }
          >
            <HeaderActions />
          </Suspense>
        </div>
      </div>
    </header>
  );
}

const MAKER = {
  handle: 'rlarudgh',
  links: [['GitHub', 'https://github.com/rlarudgh']],
} as const;

export function SiteFooter() {
  return (
    <footer className="border-t border-line bg-subtle">
      <div className="mx-auto max-w-6xl px-5 sm:px-8">
        <div className="grid gap-10 py-12 sm:grid-cols-[1fr_auto]">
          <div className="max-w-xs space-y-3">
            <Logo />
            <p className="text-sm leading-relaxed text-ink-soft">
              오늘 할 일을 적고, 옆 사람이 하나씩 지워 가는 걸 보면서 끝까지 가는 개발자 모각코.
            </p>
          </div>
          <div className="space-y-3 text-sm sm:text-right">
            <p className="font-semibold text-ink">만든 사람</p>
            <p className="text-ink-soft">
              <span className="font-mono text-ink">@{MAKER.handle}</span> · 혼자 만들고 있어요
            </p>
            <ul className="flex gap-4 sm:justify-end">
              {MAKER.links.map(([label, href]) => (
                <li key={href}>
                  <a
                    href={href}
                    target="_blank"
                    rel="noreferrer"
                    className="text-ink-soft underline decoration-line underline-offset-4 transition hover:text-ink hover:decoration-ink"
                  >
                    {label}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line py-5 text-xs text-muted">
          <span>© kkiri</span>
          <span>한 줄이라도 커밋했다면, 오늘도 충분히 한 거예요.</span>
        </div>
      </div>
    </footer>
  );
}

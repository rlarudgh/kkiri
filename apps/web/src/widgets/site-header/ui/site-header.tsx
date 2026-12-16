import Link from 'next/link';
import { Suspense } from 'react';
import { LogoutButton } from '@/features/auth';
import { sessionToken } from '@/shared/api/server';
import { buttonClass } from '@/shared/ui';

export function Logo() {
  return (
    <Link href="/" className="text-[20px] font-extrabold tracking-[-0.04em] text-ink">
      kkiri<span className="text-brand-600">.</span>
    </Link>
  );
}

async function AccountLinks() {
  const loggedIn = Boolean(await sessionToken());
  return loggedIn ? (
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
  );
}

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-30 border-b border-line bg-white/95 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-8 px-5 sm:px-8">
        <Logo />
        <nav className="hidden gap-1 text-sm font-medium sm:flex">
          <Link
            href="/studies"
            className="rounded-lg px-3 py-1.5 text-ink-soft transition hover:bg-subtle hover:text-ink"
          >
            스터디 찾기
          </Link>
        </nav>
        <div className="ml-auto flex items-center gap-2">
          <Suspense fallback={<span className="h-8 w-40" />}>
            <AccountLinks />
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

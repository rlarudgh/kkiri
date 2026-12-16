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

export function SiteFooter() {
  return (
    <footer className="border-t border-line">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-4 px-5 py-8 text-sm text-muted sm:px-8">
        <span className="font-bold text-ink">kkiri</span>
        <span>같이 앉아서, 각자 코딩하기</span>
        <Link href="/studies" className="ml-auto hover:text-ink">
          스터디 찾기
        </Link>
      </div>
    </footer>
  );
}

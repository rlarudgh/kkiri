import Link from 'next/link';
import { Suspense } from 'react';
import { LogoutButton } from '@/features/auth';
import { sessionToken } from '@/shared/api/server';
import { buttonClass } from '@/shared/ui';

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
    <Link href="/login" className={buttonClass('primary', 'sm')}>
      로그인
    </Link>
  );
}

export function SiteHeader() {
  return (
    <header className="border-b border-line bg-surface/80 backdrop-blur">
      <div className="mx-auto flex h-14 max-w-5xl items-center gap-4 px-4">
        <Link href="/" className="text-lg font-bold tracking-tight text-brand-700">
          kkiri
        </Link>
        <nav className="flex gap-1 text-sm">
          <Link href="/studies" className="rounded-md px-2 py-1 text-ink-soft hover:bg-subtle">
            스터디 찾기
          </Link>
        </nav>
        <div className="ml-auto flex items-center gap-2">
          <Suspense fallback={<span className="h-8 w-20" />}>
            <AccountLinks />
          </Suspense>
        </div>
      </div>
    </header>
  );
}

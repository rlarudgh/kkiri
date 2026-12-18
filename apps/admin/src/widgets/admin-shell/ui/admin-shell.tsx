import type { ReactNode } from 'react';
import { LogoutButton } from '@/features/auth';
import { NavLink } from './nav-link';

const NAV = [
  ['/', '현황'],
  ['/studies', '스터디'],
  ['/users', '사용자'],
] as const;

/** Console frame: brand, section navigation and logout. */
export function AdminShell({ children }: { children: ReactNode }) {
  return (
    <>
      <header className="sticky top-0 z-30 border-b border-line bg-white">
        <div className="mx-auto flex h-14 max-w-6xl items-center gap-6 px-5 sm:px-8">
          <span className="text-[17px] font-extrabold tracking-[-0.04em] text-ink">
            kkiri<span className="text-brand-600">.</span>
            <span className="ml-1.5 text-sm font-semibold tracking-normal text-muted">관리</span>
          </span>
          <nav aria-label="관리 메뉴" className="flex items-center gap-1">
            {NAV.map(([href, label]) => (
              <NavLink key={href} href={href}>
                {label}
              </NavLink>
            ))}
          </nav>
          <div className="ml-auto">
            <LogoutButton />
          </div>
        </div>
      </header>
      <main className="mx-auto w-full max-w-6xl flex-1 px-5 py-10 sm:px-8">{children}</main>
    </>
  );
}

'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cn } from '@/shared/lib';

/** Header link that marks the current section. */
export function NavLink({
  href,
  children,
  className,
}: {
  href: string;
  children: string;
  className?: string;
}) {
  const pathname = usePathname();
  const active = pathname === href || pathname.startsWith(`${href}/`);
  return (
    <Link
      href={href}
      aria-current={active ? 'page' : undefined}
      className={cn(
        'rounded-lg px-3 py-1.5 text-sm font-medium transition hover:bg-subtle hover:text-ink',
        active ? 'bg-subtle text-ink' : 'text-ink-soft',
        className,
      )}
    >
      {children}
    </Link>
  );
}

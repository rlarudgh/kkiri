import Link from 'next/link';
import type { ReactNode } from 'react';
import { buttonClass, Input } from '@kkiri/ui';

/** GET search form: the query lives in the URL, so results are shareable and need no client state. */
export function SearchForm({
  q,
  placeholder,
  children,
}: {
  q?: string;
  placeholder: string;
  children?: ReactNode;
}) {
  return (
    <form method="get" className="flex flex-wrap items-center gap-2">
      <div className="w-full sm:w-72">
        <Input name="q" defaultValue={q} placeholder={placeholder} aria-label="검색어" />
      </div>
      {children}
      <button type="submit" className={buttonClass('secondary')}>
        검색
      </button>
    </form>
  );
}

/** "Next page" link that keeps the current filters. */
export function NextPageLink({
  path,
  params,
  cursor,
}: {
  path: string;
  params: Record<string, string | boolean | undefined>;
  cursor: string | null;
}) {
  const search = new URLSearchParams();
  for (const [k, v] of Object.entries(params))
    if (v !== undefined && v !== '') search.set(k, String(v));
  const first = search.toString();
  if (cursor) search.set('cursor', cursor);
  return (
    <div className="flex justify-between gap-2">
      <Link href={first ? `${path}?${first}` : path} className={buttonClass('ghost', 'sm')}>
        처음으로
      </Link>
      {cursor ? (
        <Link href={`${path}?${search.toString()}`} className={buttonClass('secondary', 'sm')}>
          다음 페이지
        </Link>
      ) : null}
    </div>
  );
}

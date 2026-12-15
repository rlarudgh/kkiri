'use client';

import { queryKeys } from '@kkiri/api-client';
import type { CursorPage, StudyListQuery, StudySummary } from '@kkiri/schema';
import { useInfiniteQuery } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';
import { StudyCard } from '@/entities/study';
import { api } from '@/shared/api';
import { EmptyState, Skeleton } from '@/shared/ui';

/** First page comes from the server render; later pages load as the sentinel scrolls into view. */
export function StudyList({
  query,
  firstPage,
}: {
  query: Partial<StudyListQuery>;
  firstPage: CursorPage<StudySummary>;
}) {
  const sentinel = useRef<HTMLDivElement>(null);
  const list = useInfiniteQuery({
    queryKey: queryKeys.studies(query),
    queryFn: ({ pageParam, signal }) => api.studies.list({ ...query, cursor: pageParam }, signal),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
    initialData: { pages: [firstPage], pageParams: [undefined] },
  });

  const { hasNextPage, isFetchingNextPage, fetchNextPage } = list;
  useEffect(() => {
    const el = sentinel.current;
    if (!el || !hasNextPage) return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting && !isFetchingNextPage) void fetchNextPage();
      },
      { rootMargin: '400px' },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [hasNextPage, isFetchingNextPage, fetchNextPage]);

  const items = list.data.pages.flatMap((p) => p.items);
  if (items.length === 0)
    return (
      <EmptyState title="조건에 맞는 스터디가 없어요">
        필터를 바꾸거나 직접 만들어 보세요.
      </EmptyState>
    );
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((s) => (
          <StudyCard key={s.id} study={s} />
        ))}
        {isFetchingNextPage ? [0, 1, 2].map((i) => <Skeleton key={i} className="h-40" />) : null}
      </div>
      <div ref={sentinel} aria-hidden />
    </>
  );
}

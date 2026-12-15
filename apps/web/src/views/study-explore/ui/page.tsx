import { StudyListQuery } from '@kkiri/schema';
import { Suspense } from 'react';
import { publicApi } from '@/shared/api/server';
import { Skeleton } from '@/shared/ui';
import { StudyFilters, StudyList } from '@/widgets/study-explorer';

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

async function Results({ searchParams }: { searchParams: SearchParams }) {
  const raw = await searchParams;
  const parsed = StudyListQuery.safeParse(raw);
  const query = parsed.success ? { ...parsed.data, limit: 12, cursor: undefined } : { limit: 12 };
  const firstPage = await publicApi().studies.list(query);
  return (
    <div className="space-y-6">
      <StudyFilters query={query} />
      <StudyList query={query} firstPage={firstPage} />
    </div>
  );
}

/** SSR: filter combinations are unbounded, and crawlers must see the list in HTML. */
export function StudyExplorePage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">스터디 찾기</h1>
      <Suspense fallback={<Skeleton className="h-64" />}>
        <Results searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

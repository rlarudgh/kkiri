import { StudyListQuery } from '@kkiri/schema';
import { Suspense } from 'react';
import { publicApi } from '@/shared/api/server';
import { PageHeader, Skeleton } from '@/shared/ui';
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
    <div className="space-y-8">
      <PageHeader
        title="스터디 찾기"
        description="관심 있는 기술과 지역으로 함께할 모각코를 찾아보세요."
      />
      <Suspense fallback={<Skeleton className="h-64" />}>
        <Results searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

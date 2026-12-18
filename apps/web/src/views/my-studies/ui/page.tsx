import type { MyMembership, Study } from '@kkiri/schema';
import Link from 'next/link';
import { Suspense } from 'react';
import { StudyCard } from '@/entities/study';
import { getStudy } from '@/entities/study/server';
import { serverApi } from '@/shared/api/server';
import { cn } from '@/shared/lib';
import { Badge, buttonClass, EmptyState, PageHeader, Skeleton } from '@/shared/ui';

type Entry = { membership: MyMembership; study: Study };

/** Study details come from the cached public fetcher (invalidated by `study:{slug}`). */
async function load(memberships: MyMembership[]): Promise<Entry[]> {
  const found = await Promise.all(
    memberships.map(async (membership) => {
      const r = await getStudy(membership.study.slug);
      return r.kind === 'found' ? { membership, study: r.study } : null;
    }),
  );
  return found.filter((e): e is Entry => e !== null);
}

function Section({
  title,
  entries,
  manage = false,
}: {
  title: string;
  entries: Entry[];
  manage?: boolean;
}) {
  if (entries.length === 0) return null;
  return (
    <section className="space-y-4">
      <h2 className="text-lg font-bold">
        {title} <span className="text-muted tabular-nums">{entries.length}</span>
      </h2>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {entries.map(({ membership, study }) => (
          <div key={membership.id} className="flex flex-col gap-2">
            <StudyCard study={study} />
            {manage ? (
              <Link
                href={`/app/studies/${study.id}/manage`}
                className={cn(buttonClass('secondary', 'sm'), 'w-full')}
              >
                관리하기
              </Link>
            ) : null}
          </div>
        ))}
      </div>
    </section>
  );
}

function PendingList({ entries }: { entries: Entry[] }) {
  if (entries.length === 0) return null;
  return (
    <section className="space-y-4">
      <h2 className="text-lg font-bold">
        승인 대기 <span className="text-muted tabular-nums">{entries.length}</span>
      </h2>
      <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-white">
        {entries.map(({ membership, study }) => (
          <li key={membership.id}>
            <Link
              href={`/studies/${study.slug}`}
              className="flex items-center gap-3 px-5 py-4 transition hover:bg-subtle"
            >
              <span className="min-w-0 flex-1 truncate font-semibold">{study.title}</span>
              <Badge tone="warn">승인 대기</Badge>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

async function MyStudies() {
  const entries = await load(await (await serverApi()).me.memberships());
  if (entries.length === 0) {
    return (
      <EmptyState title="참여 중인 스터디가 없어요">
        <Link href="/studies" className="font-semibold text-brand-600 hover:underline">
          스터디 찾아보기
        </Link>
      </EmptyState>
    );
  }
  const approved = entries.filter((e) => e.membership.status === 'approved');
  return (
    <div className="space-y-10">
      <Section
        title="운영 중"
        entries={approved.filter((e) => e.membership.role === 'owner')}
        manage
      />
      <Section title="참여 중" entries={approved.filter((e) => e.membership.role !== 'owner')} />
      <PendingList entries={entries.filter((e) => e.membership.status === 'pending')} />
    </div>
  );
}

export function MyStudiesPage() {
  return (
    <div className="space-y-8">
      <PageHeader
        title="내 스터디"
        description="운영하거나 참여 중인 스터디예요."
        actions={
          <Link href="/app/studies/new" className={buttonClass('primary')}>
            + 스터디 만들기
          </Link>
        }
      />
      <Suspense fallback={<Skeleton className="h-64" />}>
        <MyStudies />
      </Suspense>
    </div>
  );
}

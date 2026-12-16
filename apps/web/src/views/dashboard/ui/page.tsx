import Link from 'next/link';
import { Suspense } from 'react';
import { serverApi } from '@/shared/api/server';
import { Badge, buttonClass, EmptyState, PageHeader, Skeleton } from '@/shared/ui';
import { UpcomingSessions } from '@/widgets/upcoming-sessions';

async function Dashboard({ searchParams }: { searchParams: Promise<{ denied?: string }> }) {
  const api = await serverApi();
  const [{ denied }, me, upcoming, memberships] = await Promise.all([
    searchParams,
    api.me.get(),
    api.me.upcoming(),
    api.me.memberships(),
  ]);
  return (
    <div className="space-y-10">
      {denied ? (
        <p
          role="alert"
          className="rounded-xl border border-amber-100 bg-amber-50 px-4 py-3 text-sm text-amber-800"
        >
          그 세션은 스터디 멤버만 볼 수 있어요.
        </p>
      ) : null}
      <PageHeader
        title={`안녕하세요, ${me.displayName ?? me.username}님`}
        actions={
          <Link href="/app/studies/new" className={buttonClass('primary')}>
            + 스터디 만들기
          </Link>
        }
      />
      <div className="grid divide-y divide-line rounded-xl border border-line sm:grid-cols-3 sm:divide-x sm:divide-y-0">
        <Link
          href={`/u/${me.username}`}
          className="group px-6 py-5 transition-colors hover:bg-subtle/60"
        >
          <p className="text-sm text-muted">연속 참여</p>
          <p className="mt-1 text-2xl font-bold">
            <span className="text-brand-600">{me.streak.current}</span>일
            <span className="ml-2 text-sm font-medium text-muted group-hover:text-ink">
              최장 {me.streak.longest}일 · 잔디 보기
            </span>
          </p>
        </Link>
        <div className="px-6 py-5">
          <p className="text-sm text-muted">다가오는 세션</p>
          <p className="mt-1 text-2xl font-bold">{upcoming.length}개</p>
        </div>
        <div className="px-6 py-5">
          <p className="text-sm text-muted">참여 중인 스터디</p>
          <p className="mt-1 text-2xl font-bold">
            {memberships.filter((m) => m.status === 'approved').length}개
          </p>
        </div>
      </div>
      <section className="space-y-4">
        <h2 className="text-lg font-bold">다가오는 세션</h2>
        <UpcomingSessions sessions={upcoming} />
      </section>
      <section className="space-y-4">
        <h2 className="text-lg font-bold">내 스터디</h2>
        {memberships.length === 0 ? (
          <EmptyState title="참여 중인 스터디가 없어요">
            <Link href="/studies" className="font-semibold text-brand-600 hover:underline">
              스터디 찾아보기 →
            </Link>
          </EmptyState>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {memberships.map((m) => (
              <div
                key={m.id}
                className="flex items-center gap-3 rounded-xl border border-line bg-white px-5 py-4 transition-colors hover:border-gray-300"
              >
                <Link
                  href={`/studies/${m.study.slug}`}
                  className="min-w-0 flex-1 truncate font-semibold hover:text-brand-700"
                >
                  {m.study.title}
                </Link>
                {m.status === 'pending' ? <Badge tone="warn">승인 대기</Badge> : null}
                {m.role === 'owner' ? (
                  <Link
                    href={`/app/studies/${m.study.id}/manage`}
                    className={buttonClass('secondary', 'sm')}
                  >
                    관리
                  </Link>
                ) : null}
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

export function DashboardPage({ searchParams }: { searchParams: Promise<{ denied?: string }> }) {
  return (
    <Suspense fallback={<Skeleton className="h-96" />}>
      <Dashboard searchParams={searchParams} />
    </Suspense>
  );
}

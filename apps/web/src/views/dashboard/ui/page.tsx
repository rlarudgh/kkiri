import Link from 'next/link';
import { Suspense } from 'react';
import { serverApi } from '@/shared/api/server';
import { Badge, buttonClass, Card, EmptyState, Skeleton } from '@/shared/ui';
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
    <div className="space-y-8">
      {denied ? (
        <p role="alert" className="rounded-lg bg-amber-50 px-4 py-2 text-sm text-amber-800">
          그 세션은 스터디 멤버만 볼 수 있어요.
        </p>
      ) : null}
      <div className="flex flex-wrap items-end gap-4">
        <div className="flex-1">
          <h1 className="text-2xl font-bold">안녕하세요, {me.displayName ?? me.username}님</h1>
          <p className="text-muted">
            <Link href={`/u/${me.username}`} className="hover:underline">
              🔥 {me.streak.current}일 연속 · 최장 {me.streak.longest}일
            </Link>
          </p>
        </div>
        <Link href="/app/studies/new" className={buttonClass('primary')}>
          스터디 만들기
        </Link>
      </div>
      <section className="space-y-3">
        <h2 className="font-semibold">다가오는 세션</h2>
        <UpcomingSessions sessions={upcoming} />
      </section>
      <section className="space-y-3">
        <h2 className="font-semibold">내 스터디</h2>
        {memberships.length === 0 ? (
          <EmptyState title="참여 중인 스터디가 없어요">
            <Link href="/studies" className="text-brand-700 hover:underline">
              스터디 찾아보기
            </Link>
          </EmptyState>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {memberships.map((m) => (
              <Card key={m.id} className="flex items-center gap-3">
                <Link
                  href={`/studies/${m.study.slug}`}
                  className="flex-1 font-medium hover:underline"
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
              </Card>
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

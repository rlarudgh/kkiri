import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { getProfile } from '@/entities/user/server';
import { Avatar, Card, Skeleton } from '@/shared/ui';
import { ContributionHeatmap } from '@/widgets/contribution-heatmap';

type Params = Promise<{ username: string }>;

async function Profile({ params }: { params: Params }) {
  const { username } = await params;
  const data = await getProfile(username);
  if (!data) notFound();
  const { profile, activity, year } = data;
  return (
    <div className="space-y-10">
      <div className="flex flex-wrap items-center gap-5 border-b border-line pb-8">
        <Avatar src={profile.avatarUrl} name={profile.username} size={72} />
        <div className="min-w-0 flex-1">
          <h1 className="text-[26px] font-bold leading-tight tracking-tight text-ink">
            {profile.displayName ?? profile.username}
          </h1>
          <p className="mt-1 text-[15px] text-muted">@{profile.username}</p>
        </div>
        <dl className="flex gap-8 text-right">
          <div>
            <dt className="text-sm text-muted">연속 참여</dt>
            <dd className="mt-1 text-2xl font-bold tabular-nums text-brand-600">
              {profile.streak.current}
              <span className="ml-0.5 text-base font-medium text-ink-soft">일</span>
            </dd>
          </div>
          <div>
            <dt className="text-sm text-muted">최장 기록</dt>
            <dd className="mt-1 text-2xl font-bold tabular-nums text-ink">
              {profile.streak.longest}
              <span className="ml-0.5 text-base font-medium text-ink-soft">일</span>
            </dd>
          </div>
        </dl>
      </div>
      <section className="space-y-4">
        <h2 className="text-lg font-semibold text-ink">{year}년 활동</h2>
        <Card>
          <ContributionHeatmap year={year} activity={activity} />
        </Card>
      </section>
      <section className="space-y-4">
        <h2 className="text-lg font-semibold text-ink">참여 중인 스터디</h2>
        {profile.studies.length === 0 ? (
          <p className="text-[15px] text-muted">아직 참여 중인 스터디가 없어요.</p>
        ) : (
          <ul className="divide-y divide-line rounded-xl border border-line bg-white">
            {profile.studies.map((s) => (
              <li key={s.slug}>
                <Link
                  href={`/studies/${s.slug}`}
                  className="flex items-center justify-between px-5 py-4 text-[15px] font-medium text-ink transition-colors hover:bg-subtle"
                >
                  {s.title}
                  <span aria-hidden className="text-muted">
                    →
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

export function ProfilePage({ params }: { params: Params }) {
  return (
    <Suspense fallback={<Skeleton className="h-64" />}>
      <Profile params={params} />
    </Suspense>
  );
}

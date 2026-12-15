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
    <div className="space-y-6">
      <div className="flex items-center gap-4">
        <Avatar src={profile.avatarUrl} name={profile.username} size={64} />
        <div>
          <h1 className="text-2xl font-bold">{profile.displayName ?? profile.username}</h1>
          <p className="text-muted">@{profile.username}</p>
        </div>
        <div className="ml-auto text-right">
          <p className="text-3xl font-bold">🔥 {profile.streak.current}</p>
          <p className="text-xs text-muted">연속 참여 · 최장 {profile.streak.longest}일</p>
        </div>
      </div>
      <Card>
        <ContributionHeatmap year={year} activity={activity} />
      </Card>
      <section className="space-y-2">
        <h2 className="font-semibold">참여 중인 스터디</h2>
        <ul className="space-y-1">
          {profile.studies.map((s) => (
            <li key={s.slug}>
              <Link href={`/studies/${s.slug}`} className="text-brand-700 hover:underline">
                {s.title}
              </Link>
            </li>
          ))}
        </ul>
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

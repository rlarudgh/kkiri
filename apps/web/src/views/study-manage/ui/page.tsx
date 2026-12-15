import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { Suspense } from 'react';
import { MemberList } from '@/features/manage-members';
import { ScheduleForm, SessionList } from '@/features/schedule-session';
import { serverApi } from '@/shared/api/server';
import { Card, Skeleton } from '@/shared/ui';

type Params = Promise<{ id: string }>;

async function Manage({ params }: { params: Params }) {
  const { id } = await params;
  const api = await serverApi();
  const memberships = await api.me.memberships();
  const mine = memberships.find((m) => m.study.id === id);
  if (!mine) notFound();
  if (mine.role !== 'owner') redirect(`/studies/${mine.study.slug}`);
  const [members, study] = await Promise.all([
    api.studies.members(id),
    api.studies.get(mine.study.slug),
  ]);
  return (
    <div className="space-y-8">
      <div>
        <Link href={`/studies/${study.slug}`} className="text-sm text-muted hover:underline">
          공개 페이지 보기
        </Link>
        <h1 className="text-2xl font-bold">{study.title} 관리</h1>
      </div>
      <div className="grid gap-8 lg:grid-cols-2">
        <Card className="space-y-4">
          <h2 className="font-semibold">신청과 멤버</h2>
          <MemberList studyId={id} initial={members} />
        </Card>
        <div className="space-y-6">
          <Card className="space-y-4">
            <h2 className="font-semibold">반복 일정</h2>
            <ScheduleForm studyId={id} timezone={study.timezone} />
          </Card>
          <Card className="space-y-4">
            <h2 className="font-semibold">앞으로 4주</h2>
            <SessionList studyId={id} timezone={study.timezone} />
          </Card>
        </div>
      </div>
    </div>
  );
}

export function StudyManagePage({ params }: { params: Params }) {
  return (
    <Suspense fallback={<Skeleton className="h-96" />}>
      <Manage params={params} />
    </Suspense>
  );
}

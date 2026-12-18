import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { Suspense } from 'react';
import { InvitePanel } from '@/features/manage-invites';
import { MemberList } from '@/features/manage-members';
import { ScheduleForm, SessionList } from '@/features/schedule-session';
import { serverApi } from '@/shared/api/server';
import { buttonClass, Card, PageHeader, Skeleton } from '@/shared/ui';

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
      <PageHeader
        eyebrow="스터디 관리"
        title={study.title}
        actions={
          <Link href={`/studies/${study.slug}`} className={buttonClass('secondary', 'sm')}>
            공개 페이지 보기
          </Link>
        }
      />
      <div className="grid gap-8 lg:grid-cols-2">
        <div className="space-y-6">
          <Card className="space-y-4">
            <h2 className="text-base font-semibold text-ink">신청과 멤버</h2>
            <MemberList studyId={id} initial={members} />
          </Card>
          <Card className="space-y-4">
            <h2 className="text-base font-semibold text-ink">초대 링크</h2>
            <InvitePanel studyId={id} timezone={study.timezone} />
          </Card>
        </div>
        <div className="space-y-6">
          <Card className="space-y-4">
            <h2 className="text-base font-semibold text-ink">반복 일정</h2>
            <ScheduleForm studyId={id} timezone={study.timezone} />
          </Card>
          <Card className="space-y-4">
            <h2 className="text-base font-semibold text-ink">앞으로 4주</h2>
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

import Link from 'next/link';
import { serverApi, sessionToken } from '@/shared/api/server';
import { buttonClass } from '@/shared/ui';
import { ApplyForm } from './apply-form';

/** Request-time part of the (otherwise cached) study page: depends on who is looking. */
export async function ApplySection({
  studyId,
  slug,
  recruiting,
}: {
  studyId: string;
  slug: string;
  recruiting: boolean;
}) {
  if (!(await sessionToken())) {
    return (
      <Link
        href={`/login?next=${encodeURIComponent(`/studies/${slug}`)}`}
        className={buttonClass('primary') + ' w-full'}
      >
        로그인하고 신청하기
      </Link>
    );
  }
  const memberships = await (await serverApi()).me.memberships().catch(() => []);
  const mine = memberships.find((m) => m.studyId === studyId);
  if (mine?.status === 'approved') {
    return (
      <Link href="/app" className={buttonClass('secondary') + ' w-full'}>
        참여 중 · 대시보드로
      </Link>
    );
  }
  if (mine?.status === 'pending')
    return <p className="text-sm text-muted">신청을 검토하고 있어요.</p>;
  if (!recruiting) return <p className="text-sm text-muted">모집이 마감되었습니다.</p>;
  return <ApplyForm studyId={studyId} />;
}

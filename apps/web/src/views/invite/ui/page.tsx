import { isApiError } from '@kkiri/api-client';
import type { InvitePreview } from '@kkiri/schema';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { StudyTags } from '@/entities/study';
import { AcceptInviteButton } from '@/features/accept-invite';
import { serverApi, sessionToken } from '@/shared/api/server';
import { cn, formatDateTime, MODE_LABEL } from '@/shared/lib';
import { Avatar, Badge, buttonClass, Card, Skeleton } from '@/shared/ui';

type Params = Promise<{ code: string }>;

/** Invite links are private: keep them out of search results. */
export const inviteMetadata: Metadata = {
  title: '스터디 초대 · kkiri',
  robots: { index: false, follow: false },
};

type Lookup = { kind: 'ok'; preview: InvitePreview } | { kind: 'expired' };

async function lookup(code: string): Promise<Lookup> {
  try {
    return { kind: 'ok', preview: await (await serverApi()).invites.preview(code) };
  } catch (e) {
    if (isApiError(e, 'INVITE_EXPIRED')) return { kind: 'expired' };
    if (isApiError(e) && e.isClientError) notFound();
    throw e;
  }
}

/** What the visitor can do: log in first, open the study they already belong to, or join. */
async function JoinAction({
  code,
  studyId,
  slug,
}: {
  code: string;
  studyId: string;
  slug: string;
}) {
  if (!(await sessionToken())) {
    return (
      <Link
        href={`/login?next=${encodeURIComponent(`/i/${code}`)}`}
        className={cn(buttonClass('primary', 'lg'), 'w-full')}
      >
        로그인하고 참여하기
      </Link>
    );
  }
  const memberships = await (await serverApi()).me.memberships().catch(() => []);
  if (memberships.some((m) => m.studyId === studyId && m.status === 'approved')) {
    return (
      <div className="space-y-3">
        <p className="text-sm text-muted">이미 참여 중인 스터디예요.</p>
        <Link href={`/studies/${slug}`} className={cn(buttonClass('secondary', 'lg'), 'w-full')}>
          스터디 페이지로
        </Link>
      </div>
    );
  }
  return <AcceptInviteButton code={code} />;
}

async function Invite({ params }: { params: Params }) {
  const { code } = await params;
  const result = await lookup(code);
  if (result.kind === 'expired') {
    return (
      <Card className="space-y-2 text-center">
        <h1 className="text-[20px] font-bold text-ink">만료된 초대 링크예요</h1>
        <p className="text-sm text-muted">스터디 운영자에게 새 링크를 요청해 주세요.</p>
      </Card>
    );
  }
  const { study, expiresAt } = result.preview;
  return (
    <Card className="space-y-6">
      <div className="space-y-3">
        <p className="text-sm font-medium text-muted">
          {study.owner.username}님이 스터디에 초대했어요
        </p>
        <h1 className="text-[26px] font-bold leading-tight tracking-tight text-ink">
          {study.title}
        </h1>
        <div className="flex flex-wrap items-center gap-2">
          <Badge>{MODE_LABEL[study.mode]}</Badge>
          {study.region ? <Badge>{study.region}</Badge> : null}
        </div>
        <StudyTags tags={study.tags} />
      </div>
      <p className="line-clamp-4 whitespace-pre-wrap text-sm leading-relaxed text-ink-soft">
        {study.description}
      </p>
      <dl className="space-y-3 border-y border-line py-5 text-sm">
        <div className="flex justify-between gap-4">
          <dt className="text-muted">참여 인원</dt>
          <dd className="font-medium tabular-nums">
            {study.memberCount} / {study.capacity}명
          </dd>
        </div>
        <div className="flex justify-between gap-4">
          <dt className="text-muted">다음 세션</dt>
          <dd className="text-right font-medium">
            {study.nextSessionAt ? formatDateTime(study.nextSessionAt, study.timezone) : '준비 중'}
          </dd>
        </div>
        <div className="flex items-center justify-between">
          <dt className="text-muted">운영자</dt>
          <dd className="flex items-center gap-2 font-medium">
            <Avatar src={study.owner.avatarUrl} name={study.owner.username} size={22} />
            {study.owner.username}
          </dd>
        </div>
      </dl>
      <Suspense fallback={<Skeleton className="h-12" />}>
        <JoinAction code={code} studyId={study.id} slug={study.slug} />
      </Suspense>
      {expiresAt ? (
        <p className="text-center text-xs text-muted">
          {formatDateTime(expiresAt, study.timezone)}까지 유효한 링크예요
        </p>
      ) : null}
    </Card>
  );
}

/** `/i/[code]`: request-time page (the invite may be revoked at any moment). */
export function InvitePage({ params }: { params: Params }) {
  return (
    <div className="mx-auto max-w-md">
      <Suspense fallback={<Skeleton className="h-96" />}>
        <Invite params={params} />
      </Suspense>
    </div>
  );
}

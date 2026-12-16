import type { Study } from '@kkiri/schema';
import type { Metadata } from 'next';
import { notFound, permanentRedirect } from 'next/navigation';
import { Suspense } from 'react';
import { StudyTags } from '@/entities/study';
import { getStudy } from '@/entities/study/server';
import { ApplySection } from '@/features/apply-study';
import { publicEnv } from '@/shared/config';
import { formatDateTime, MODE_LABEL } from '@/shared/lib';
import { Avatar, Badge, Card, Skeleton } from '@/shared/ui';

type Params = Promise<{ slug: string }>;

async function resolve(slug: string): Promise<Study> {
  const r = await getStudy(slug);
  if (r.kind === 'moved') permanentRedirect(`/studies/${r.slug}`);
  if (r.kind === 'missing') notFound();
  return r.study;
}

export async function generateStudyMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { slug } = await params;
  const r = await getStudy(slug);
  if (r.kind !== 'found') return { title: '스터디를 찾을 수 없어요 · kkiri' };
  const { study } = r;
  const description = study.description.slice(0, 150);
  return {
    title: `${study.title} · kkiri`,
    description,
    alternates: { canonical: `/studies/${study.slug}` },
    openGraph: {
      title: study.title,
      description,
      url: `${publicEnv.siteUrl}/studies/${study.slug}`,
      type: 'website',
    },
  };
}

function StudyJsonLd({ study }: { study: Study }) {
  const data = {
    '@context': 'https://schema.org',
    '@type': 'Event',
    name: study.title,
    description: study.description.slice(0, 300),
    startDate: study.nextSessionAt ?? undefined,
    eventAttendanceMode:
      study.mode === 'online'
        ? 'https://schema.org/OnlineEventAttendanceMode'
        : 'https://schema.org/OfflineEventAttendanceMode',
    location:
      study.mode === 'online'
        ? { '@type': 'VirtualLocation', url: `${publicEnv.siteUrl}/studies/${study.slug}` }
        : { '@type': 'Place', name: study.region },
    organizer: { '@type': 'Person', name: study.owner.username },
  };
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, '\\u003c') }}
    />
  );
}

async function StudyDetail({ params }: { params: Params }) {
  const { slug } = await params;
  const study = await resolve(slug);
  const fill = Math.min(100, Math.round((study.memberCount / study.capacity) * 100));
  return (
    <div className="grid gap-10 lg:grid-cols-[1fr_22rem]">
      <article className="space-y-8">
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <Badge>{MODE_LABEL[study.mode]}</Badge>
            {study.region ? <Badge>{study.region}</Badge> : null}
            {study.status !== 'recruiting' ? <Badge tone="warn">모집 마감</Badge> : null}
          </div>
          <h1 className="text-[30px] font-bold leading-tight tracking-tight text-ink">
            {study.title}
          </h1>
          <StudyTags tags={study.tags} />
        </div>
        <div className="border-t border-line pt-8">
          <p className="whitespace-pre-wrap text-[15px] leading-[1.8] text-ink-soft">
            {study.description}
          </p>
        </div>
      </article>
      <aside>
        <Card className="space-y-6 lg:sticky lg:top-24">
          <div className="space-y-2">
            <div className="flex items-baseline justify-between">
              <span className="text-sm font-semibold text-ink-soft">참여 인원</span>
              <span className="text-sm">
                <b className="text-lg text-brand-600">{study.memberCount}</b>
                <span className="text-muted"> / {study.capacity}명</span>
              </span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-subtle">
              <div className="h-full rounded-full bg-brand-500" style={{ width: `${fill}%` }} />
            </div>
          </div>
          <dl className="space-y-3 border-y border-line py-5 text-sm">
            <div className="flex justify-between gap-4">
              <dt className="text-muted">다음 세션</dt>
              <dd className="text-right font-medium">
                {study.nextSessionAt
                  ? formatDateTime(study.nextSessionAt, study.timezone)
                  : '준비 중'}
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
          <Suspense fallback={<Skeleton className="h-11" />}>
            <ApplySection
              studyId={study.id}
              slug={study.slug}
              recruiting={study.status === 'recruiting'}
            />
          </Suspense>
        </Card>
      </aside>
      <StudyJsonLd study={study} />
    </div>
  );
}

/**
 * ISR with Cache Components: the study data is cached per slug and invalidated on change by tag;
 * only the apply box depends on the visitor and streams in at request time.
 */
export function StudyDetailPage({ params }: { params: Params }) {
  return (
    <Suspense fallback={<Skeleton className="h-96" />}>
      <StudyDetail params={params} />
    </Suspense>
  );
}

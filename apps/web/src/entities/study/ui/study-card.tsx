import type { StudySummary } from '@kkiri/schema';
import Link from 'next/link';
import { formatDateTime, MODE_LABEL } from '@/shared/lib';
import { Badge } from '@/shared/ui';

export function StudyTags({ tags }: { tags: string[] }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {tags.map((t) => (
        <Badge key={t} tone="brand">
          #{t}
        </Badge>
      ))}
    </div>
  );
}

export function StudyCard({ study }: { study: StudySummary }) {
  const full = study.memberCount >= study.capacity;
  return (
    <Link
      href={`/studies/${study.slug}`}
      className="group flex flex-col gap-3 rounded-xl border border-line bg-surface p-5 transition-shadow hover:shadow-md"
    >
      <div className="flex items-center gap-2 text-xs text-muted">
        <Badge>{MODE_LABEL[study.mode]}</Badge>
        {study.region ? <span>{study.region}</span> : null}
        <span className="ml-auto">
          {study.memberCount}/{study.capacity}명{full ? ' · 마감' : ''}
        </span>
      </div>
      <h3 className="line-clamp-2 font-semibold text-ink group-hover:text-brand-700">
        {study.title}
      </h3>
      <StudyTags tags={study.tags} />
      <p className="mt-auto text-xs text-muted">
        {study.nextSessionAt ? `다음 세션 ${formatDateTime(study.nextSessionAt)}` : '일정 준비 중'}
      </p>
    </Link>
  );
}

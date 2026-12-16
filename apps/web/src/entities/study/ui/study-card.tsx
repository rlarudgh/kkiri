import type { StudySummary } from '@kkiri/schema';
import Link from 'next/link';
import { formatDateTime, MODE_LABEL } from '@/shared/lib';
import { Badge } from '@/shared/ui';

export function StudyTags({ tags }: { tags: string[] }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {tags.map((t) => (
        <span
          key={t}
          className="rounded-md bg-subtle px-2 py-0.5 text-xs font-medium text-ink-soft"
        >
          #{t}
        </span>
      ))}
    </div>
  );
}

export function StudyCard({ study }: { study: StudySummary }) {
  const full = study.memberCount >= study.capacity;
  const fill = Math.min(100, Math.round((study.memberCount / study.capacity) * 100));
  return (
    <Link
      href={`/studies/${study.slug}`}
      className="group flex flex-col gap-4 rounded-xl border border-line bg-white p-5 transition-colors hover:border-gray-300"
    >
      <div className="flex items-center gap-2">
        <Badge>{MODE_LABEL[study.mode]}</Badge>
        {study.region ? (
          <span className="text-xs font-medium text-muted">{study.region}</span>
        ) : null}
        {full ? (
          <Badge tone="warn" className="ml-auto">
            마감
          </Badge>
        ) : null}
      </div>
      <div className="space-y-2.5">
        <h3 className="line-clamp-2 text-[17px] font-bold leading-snug text-ink transition group-hover:text-brand-700">
          {study.title}
        </h3>
        <StudyTags tags={study.tags} />
      </div>
      <div className="mt-auto space-y-2 border-t border-line pt-4">
        <div className="flex items-center justify-between text-xs">
          <span className="text-muted">
            {study.nextSessionAt
              ? `다음 세션 · ${formatDateTime(study.nextSessionAt)}`
              : '일정 준비 중'}
          </span>
          <span className="font-semibold text-ink-soft">
            {study.memberCount}/{study.capacity}명
          </span>
        </div>
        <div className="h-1.5 overflow-hidden rounded-full bg-subtle">
          <div className="h-full rounded-full bg-brand-500" style={{ width: `${fill}%` }} />
        </div>
      </div>
    </Link>
  );
}

import type { UpcomingSession } from '@kkiri/schema';
import Link from 'next/link';
import { SessionStatusBadge } from '@/entities/session';
import { formatRange } from '@/shared/lib';
import { Badge, EmptyState } from '@/shared/ui';

export function UpcomingSessions({ sessions }: { sessions: UpcomingSession[] }) {
  if (sessions.length === 0) {
    return (
      <EmptyState title="다가오는 세션이 없어요">
        참여 중인 스터디의 일정이 여기에 표시됩니다.
      </EmptyState>
    );
  }
  return (
    <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-white">
      {sessions.map((s) => (
        <li key={s.id}>
          <Link
            href={`/app/sessions/${s.id}`}
            className="group flex items-center gap-4 px-5 py-4 transition hover:bg-subtle/70"
          >
            <div className="flex-1">
              <p className="font-semibold group-hover:text-brand-700">{s.study.title}</p>
              <p className="text-sm text-muted">{formatRange(s.startsAt, s.endsAt)}</p>
            </div>
            {s.checkedIn ? <Badge tone="success">체크인 완료</Badge> : null}
            <SessionStatusBadge session={s} />
          </Link>
        </li>
      ))}
    </ul>
  );
}

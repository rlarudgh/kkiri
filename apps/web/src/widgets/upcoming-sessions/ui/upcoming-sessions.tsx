import type { UpcomingSession } from '@kkiri/schema';
import Link from 'next/link';
import { SessionStatusBadge } from '@/entities/session';
import { formatRange } from '@/shared/lib';
import { EmptyState } from '@/shared/ui';

export function UpcomingSessions({ sessions }: { sessions: UpcomingSession[] }) {
  if (sessions.length === 0) {
    return (
      <EmptyState title="다가오는 세션이 없어요">
        참여 중인 스터디의 일정이 여기에 표시됩니다.
      </EmptyState>
    );
  }
  return (
    <ul className="divide-y divide-line rounded-xl border border-line bg-surface">
      {sessions.map((s) => (
        <li key={s.id}>
          <Link
            href={`/app/sessions/${s.id}`}
            className="flex items-center gap-3 p-4 hover:bg-subtle"
          >
            <div className="flex-1">
              <p className="font-medium">{s.study.title}</p>
              <p className="text-sm text-muted">{formatRange(s.startsAt, s.endsAt)}</p>
            </div>
            {s.checkedIn ? (
              <span className="text-xs font-medium text-emerald-700">체크인 완료</span>
            ) : null}
            <SessionStatusBadge session={s} />
          </Link>
        </li>
      ))}
    </ul>
  );
}

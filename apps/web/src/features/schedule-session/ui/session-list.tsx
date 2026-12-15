'use client';

import { queryKeys } from '@kkiri/api-client';
import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useState } from 'react';
import { SessionStatusBadge } from '@/entities/session';
import { api } from '@/shared/api';
import { formatRange } from '@/shared/lib';
import { EmptyState, Skeleton } from '@/shared/ui';
import { CancelSessionButton } from './cancel-session-button';

const WINDOW_DAYS = 28;

/** Next four weeks of sessions with owner controls. */
export function SessionList({ studyId, timezone }: { studyId: string; timezone: string }) {
  const [range] = useState(() => {
    const from = new Date();
    from.setHours(0, 0, 0, 0);
    return {
      from: from.toISOString(),
      to: new Date(from.getTime() + WINDOW_DAYS * 86_400_000).toISOString(),
    };
  });
  const { data, isPending } = useQuery({
    queryKey: [...queryKeys.studySessions(studyId), range.from],
    queryFn: () => api.studies.sessions(studyId, range),
  });
  if (isPending) return <Skeleton className="h-32" />;
  if (!data?.length)
    return <EmptyState title="앞으로 4주간 세션이 없어요">반복 일정을 추가해 보세요.</EmptyState>;
  return (
    <ul className="divide-y divide-line rounded-xl border border-line">
      {data.map((s) => (
        <li key={s.id} className="flex items-center gap-3 p-3 text-sm">
          <Link href={`/app/sessions/${s.id}`} className="flex-1 hover:underline">
            {formatRange(s.startsAt, s.endsAt, timezone)}
          </Link>
          <SessionStatusBadge session={s} />
          <CancelSessionButton session={s} />
        </li>
      ))}
    </ul>
  );
}

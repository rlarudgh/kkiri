'use client';

import { getSessionStatus, type SessionStatus } from '@kkiri/domain';
import type { StudySession } from '@kkiri/schema';
import { useEffect, useState } from 'react';
import { Badge } from '@/shared/ui';

const LABEL: Record<
  SessionStatus,
  { text: string; tone: 'neutral' | 'brand' | 'success' | 'warn' }
> = {
  scheduled: { text: '예정', tone: 'neutral' },
  open: { text: '체크인 열림', tone: 'brand' },
  live: { text: '진행 중', tone: 'success' },
  ended: { text: '종료', tone: 'neutral' },
  canceled: { text: '취소됨', tone: 'warn' },
};

const toTimes = (s: StudySession) => ({
  startsAt: new Date(s.startsAt),
  endsAt: new Date(s.endsAt),
  canceledAt: s.canceledAt ? new Date(s.canceledAt) : null,
});

/** Session lifecycle state, re-evaluated every 30s so "open"/"live" flip on time. */
export function useSessionStatus(session: StudySession): SessionStatus {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(id);
  }, []);
  return getSessionStatus(toTimes(session), now);
}

export function SessionStatusBadge({ session }: { session: StudySession }) {
  const status = useSessionStatus(session);
  return (
    <Badge tone={LABEL[status].tone} suppressHydrationWarning>
      {LABEL[status].text}
    </Badge>
  );
}

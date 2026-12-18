'use client';

import { isApiError } from '@kkiri/api-client';
import { canCheckIn } from '@kkiri/domain';
import type { CheckInResult, StudySession } from '@kkiri/schema';
import { useMutation } from '@tanstack/react-query';
import { api } from '@/shared/api';
import { Button, ErrorText, toast } from '@/shared/ui';

interface Props {
  session: StudySession;
  checkedIn: boolean;
  onCheckedIn: (r: CheckInResult) => void;
}

export function CheckInButton({ session, checkedIn, onCheckedIn }: Props) {
  const mutation = useMutation({
    mutationFn: () => api.sessions.checkIn(session.id, { method: 'button' }),
    onSuccess: (r) => {
      toast(`체크인했어요 · ${r.streak.current}일 연속`);
      onCheckedIn(r);
    },
  });
  const open = canCheckIn(
    {
      startsAt: new Date(session.startsAt),
      endsAt: new Date(session.endsAt),
      canceledAt: session.canceledAt ? new Date(session.canceledAt) : null,
    },
    new Date(),
  );
  if (checkedIn || mutation.isSuccess) {
    return (
      <div className="text-sm font-medium text-emerald-700">
        체크인 완료{mutation.data ? ` · 🔥 ${mutation.data.streak.current}일 연속` : ''}
      </div>
    );
  }
  return (
    <div className="space-y-1">
      <Button onClick={() => mutation.mutate()} disabled={!open || mutation.isPending}>
        {open ? '체크인' : '체크인은 시작 10분 전부터'}
      </Button>
      <ErrorText>
        {mutation.error && isApiError(mutation.error) ? mutation.error.message : ''}
      </ErrorText>
    </div>
  );
}

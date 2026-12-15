'use client';

import { queryKeys } from '@kkiri/api-client';
import type { StudySession } from '@kkiri/schema';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/shared/api';
import { Button } from '@/shared/ui';

export function CancelSessionButton({ session }: { session: StudySession }) {
  const qc = useQueryClient();
  const canceled = session.canceledAt !== null;
  const m = useMutation({
    mutationFn: () => api.sessions.update(session.id, { canceled: !canceled }),
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.studySessions(session.studyId) }),
  });
  return (
    <Button
      size="sm"
      variant={canceled ? 'secondary' : 'danger'}
      disabled={m.isPending}
      onClick={() => m.mutate()}
    >
      {canceled ? '취소 철회' : '취소'}
    </Button>
  );
}

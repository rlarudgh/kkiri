'use client';

import { useActionState, useState } from 'react';
import type { ActionResult } from '@/shared/api';
import { Button, ErrorText, toast } from '@/shared/ui';
import { setSuspendedAction } from '../api/actions';

/**
 * Suspend (with a confirmation step) or lift a suspension. Not rendered for admins; the API
 * refuses to suspend them anyway.
 */
export function SuspendControl({
  id,
  username,
  suspended,
}: {
  id: string;
  username: string;
  suspended: boolean;
}) {
  const [confirming, setConfirming] = useState(false);
  const [state, action, pending] = useActionState<ActionResult, FormData>(async (prev, form) => {
    const result = await setSuspendedAction(prev, form);
    if (result?.ok) {
      toast(result.message);
      setConfirming(false);
    }
    return result;
  }, null);

  const error = state && !state.ok ? <ErrorText>{state.error}</ErrorText> : null;

  if (!suspended && !confirming) {
    return (
      <div className="space-y-1">
        <Button variant="danger" size="sm" onClick={() => setConfirming(true)}>
          정지
        </Button>
        {error}
      </div>
    );
  }

  return (
    <form action={action} className="space-y-1.5">
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="suspended" value={String(!suspended)} />
      {confirming ? (
        <p className="text-[13px] text-ink-soft">
          {username} 님을 정지할까요? 모든 기기에서 바로 로그아웃돼요.
        </p>
      ) : null}
      <div className="flex gap-2">
        <Button
          type="submit"
          variant={confirming ? 'danger' : 'secondary'}
          size="sm"
          disabled={pending}
        >
          {pending ? '처리 중…' : confirming ? '정지하기' : '정지 해제'}
        </Button>
        {confirming ? (
          <Button variant="ghost" size="sm" onClick={() => setConfirming(false)} disabled={pending}>
            취소
          </Button>
        ) : null}
      </div>
      {error}
    </form>
  );
}

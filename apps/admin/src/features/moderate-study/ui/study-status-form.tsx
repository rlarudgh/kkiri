'use client';

import type { StudyStatus } from '@kkiri/schema';
import { useActionState } from 'react';
import type { ActionResult } from '@/shared/api';
import { Button, ErrorText, Select, toast } from '@/shared/ui';
import { setStudyStatusAction } from '../api/actions';

const OPTIONS: [StudyStatus, string][] = [
  ['recruiting', '모집 중'],
  ['active', '진행 중'],
  ['archived', '보관 (숨김)'],
];

/** Changes a study's status. Archiving hides it from every public page; it can be undone. */
export function StudyStatusForm({
  id,
  status,
  title,
}: {
  id: string;
  status: StudyStatus;
  title: string;
}) {
  const [state, action, pending] = useActionState<ActionResult, FormData>(async (prev, form) => {
    const result = await setStudyStatusAction(prev, form);
    if (result?.ok) toast(result.message);
    return result;
  }, null);
  return (
    // Keyed by status: React resets the form after the action, and a remount makes the
    // select start from the saved status instead of the previous one.
    <form key={status} action={action} className="flex flex-wrap items-center gap-2">
      <input type="hidden" name="id" value={id} />
      <div className="w-36">
        <Select name="status" defaultValue={status} aria-label={`${title} 상태`}>
          {OPTIONS.map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </Select>
      </div>
      <Button type="submit" variant="secondary" disabled={pending}>
        {pending ? '바꾸는 중…' : '변경'}
      </Button>
      {state && !state.ok ? <ErrorText>{state.error}</ErrorText> : null}
    </form>
  );
}

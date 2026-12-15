'use client';

import { useDeleteGoal, useToggleGoal } from '@kkiri/api-client/react';
import type { Goal } from '@kkiri/schema';
import { api } from '@/shared/api';

export function GoalCheckbox({ goal, editable }: { goal: Goal; editable: boolean }) {
  const toggle = useToggleGoal(api, goal.sessionId);
  return (
    <input
      type="checkbox"
      className="size-4 accent-brand-600"
      checked={goal.doneAt !== null}
      disabled={!editable || goal.version < 0}
      onChange={(e) => toggle.mutate({ goalId: goal.id, done: e.target.checked })}
      aria-label={`${goal.content} 완료`}
    />
  );
}

export function DeleteGoalButton({ goal }: { goal: Goal }) {
  const remove = useDeleteGoal(api, goal.sessionId);
  return (
    <button
      type="button"
      className="rounded px-1.5 text-xs text-muted hover:bg-line hover:text-ink"
      disabled={goal.version < 0}
      onClick={() => remove.mutate({ goalId: goal.id })}
      aria-label={`${goal.content} 삭제`}
    >
      삭제
    </button>
  );
}

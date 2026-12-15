import type { Goal } from '@kkiri/schema';
import type { ReactNode } from 'react';
import { cn } from '@/shared/lib';

/** One goal line; interactive controls are injected by features (checkbox, delete). */
export function GoalRow({
  goal,
  check,
  actions,
}: {
  goal: Goal;
  check: ReactNode;
  actions?: ReactNode;
}) {
  const pending = goal.version < 0;
  return (
    <li
      className={cn(
        'group flex items-center gap-3 rounded-lg px-2 py-1.5 hover:bg-subtle',
        pending && 'opacity-60',
      )}
    >
      {check}
      <span className={cn('flex-1 text-sm', goal.doneAt && 'text-muted line-through')}>
        {goal.content}
      </span>
      {actions ? (
        <span className="opacity-0 transition-opacity group-hover:opacity-100">{actions}</span>
      ) : null}
    </li>
  );
}

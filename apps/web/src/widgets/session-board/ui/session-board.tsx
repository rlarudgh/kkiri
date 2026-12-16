'use client';

import { applySync, type GoalBoard, queryKeys, sortedGoals } from '@kkiri/api-client';
import type { Goal, PublicUser } from '@kkiri/schema';
import { useQuery } from '@tanstack/react-query';
import { GoalRow } from '@/entities/goal';
import { UserChip } from '@/entities/user';
import { AddGoalForm } from '@/features/add-goal';
import { api } from '@/shared/api';
import { DeleteGoalButton, GoalCheckbox } from '@/features/toggle-goal';
import { Card } from '@/shared/ui';

/** Goal board: mine first with editing controls, then every other member's goals live. */
export function SessionBoard(props: {
  sessionId: string;
  me: PublicUser;
  members: PublicUser[];
  editable: boolean;
}) {
  // Seeded from the room snapshot and kept current by the socket; a refetch (e.g. after a
  // mutation error) reloads the full snapshot.
  const { data: board } = useQuery<GoalBoard>({
    queryKey: queryKeys.goalBoard(props.sessionId),
    queryFn: async () => applySync(undefined, await api.sessions.goals(props.sessionId)),
    staleTime: Infinity,
  });
  const goals = board ? sortedGoals(board) : [];
  const byUser = new Map<string, Goal[]>();
  for (const g of goals) byUser.set(g.userId, [...(byUser.get(g.userId) ?? []), g]);

  const mine = byUser.get(props.me.id) ?? [];
  const others = props.members.filter((m) => m.id !== props.me.id);
  const doneCount = (list: Goal[]) => list.filter((g) => g.doneAt).length;

  return (
    <div className="space-y-4">
      <Card className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-semibold">내 목표</h2>
          <span className="text-xs text-muted">
            {doneCount(mine)}/{mine.length} 완료
          </span>
        </div>
        <ul className="space-y-0.5">
          {mine.map((g) => (
            <GoalRow
              key={g.id}
              goal={g}
              check={<GoalCheckbox goal={g} editable={props.editable} />}
              actions={props.editable ? <DeleteGoalButton goal={g} /> : null}
            />
          ))}
        </ul>
        <AddGoalForm sessionId={props.sessionId} userId={props.me.id} disabled={!props.editable} />
      </Card>
      <div className="grid gap-4 sm:grid-cols-2">
        {others.map((m) => {
          const list = byUser.get(m.id) ?? [];
          return (
            <Card key={m.id} className="space-y-2">
              <div className="flex items-center justify-between">
                <UserChip user={m} />
                <span className="text-xs text-muted">
                  {doneCount(list)}/{list.length}
                </span>
              </div>
              {list.length === 0 ? (
                <p className="text-sm text-muted">아직 목표가 없어요</p>
              ) : (
                <ul aria-live="polite" className="space-y-0.5">
                  {list.map((g) => (
                    <GoalRow
                      key={g.id}
                      goal={g}
                      check={
                        <input
                          type="checkbox"
                          className="size-4"
                          checked={g.doneAt !== null}
                          readOnly
                          tabIndex={-1}
                          aria-label={g.content}
                        />
                      }
                    />
                  ))}
                </ul>
              )}
            </Card>
          );
        })}
      </div>
    </div>
  );
}

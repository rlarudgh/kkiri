import type { Goal as GoalDto, GoalChange, StudySession as SessionDto } from '@kkiri/schema';
import type { Goal } from '../domain/goal';
import type { StudySession } from '../domain/study-session';

const isoOrNull = (d: Date | null) => (d ? d.toISOString() : null);

export function toSessionDto(session: StudySession): SessionDto {
  const s = session.snapshot();
  return {
    id: s.id,
    studyId: s.studyId,
    recurrenceId: s.recurrenceId,
    startsAt: s.startsAt.toISOString(),
    endsAt: s.endsAt.toISOString(),
    canceledAt: isoOrNull(s.canceledAt),
  };
}

export function toGoalDto(goal: Goal): GoalDto {
  const g = goal.snapshot();
  return {
    id: g.id,
    sessionId: g.sessionId,
    userId: g.userId,
    content: g.content,
    position: g.position,
    doneAt: isoOrNull(g.doneAt),
    version: g.version,
    createdAt: g.createdAt.toISOString(),
  };
}

export function toGoalChange(goal: Goal): GoalChange {
  const g = goal.snapshot();
  return goal.isDeleted
    ? { type: 'delete', goalId: g.id, userId: g.userId, version: g.version }
    : { type: 'upsert', goal: toGoalDto(goal) };
}

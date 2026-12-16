import type { StreakState } from '@kkiri/domain';
import type { CheckIn as CheckInDto, CheckInMethod } from '@kkiri/schema';
import type { Goal, GoalProps } from './goal';
import type { Recurrence, RecurrenceDraft } from './recurrence';
import type { StudySession } from './study-session';

export abstract class StudySessionRepository {
  abstract findById(id: string): Promise<StudySession | null>;
  abstract create(studyId: string, startsAt: Date, endsAt: Date): Promise<StudySession>;
  /** Inserts occurrences of a rule, skipping ones that already exist; returns how many were new. */
  abstract createForRecurrence(
    recurrence: Recurrence,
    occurrences: { startsAt: Date; endsAt: Date }[],
  ): Promise<number>;
  abstract save(session: StudySession): Promise<StudySession>;
  /** Atomically increments and returns the session's goal version (call inside a transaction). */
  abstract nextGoalVersion(sessionId: string): Promise<number>;
}

export abstract class GoalRepository {
  abstract findById(id: string): Promise<Goal | null>;
  /** Live goal count and highest position of one member in a session. */
  abstract tally(
    sessionId: string,
    userId: string,
  ): Promise<{ count: number; maxPosition: number | null }>;
  abstract create(
    goal: Pick<GoalProps, 'sessionId' | 'userId' | 'content' | 'position' | 'version'>,
  ): Promise<Goal>;
  abstract save(goal: Goal): Promise<Goal>;
  /** Goals (including tombstones) changed after `version`, oldest first, at most `limit`. */
  abstract changedSince(sessionId: string, version: number, limit: number): Promise<Goal[]>;
  /** The live board ordered by member and position. */
  abstract live(sessionId: string): Promise<Goal[]>;
  /** Hard-deletes tombstones of sessions that ended before `cutoff`. */
  abstract purgeTombstones(cutoff: Date): Promise<number>;
}

export abstract class CheckInRepository {
  /** Records attendance; throws ALREADY_CHECKED_IN on a second check-in. */
  abstract create(
    sessionId: string,
    userId: string,
    method: CheckInMethod,
    at: Date,
  ): Promise<CheckInDto>;
}

export abstract class RecurrenceRepository {
  abstract create(draft: RecurrenceDraft): Promise<Recurrence>;
  /** Rules of non-archived studies with each study's timezone. */
  abstract allActive(): Promise<{ recurrence: Recurrence; timezone: string }[]>;
}

export abstract class ActivityRepository {
  /** +1 on the user's heatmap cell for a local date. */
  abstract bump(userId: string, localDate: string): Promise<void>;
  /** Current streak, row-locked until the transaction ends. */
  abstract lockStreak(userId: string): Promise<StreakState>;
  abstract saveStreak(userId: string, state: StreakState): Promise<void>;
}

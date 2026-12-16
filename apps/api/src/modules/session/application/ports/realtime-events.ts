import type { CheckIn, GoalChange, StudySession } from '@kkiri/schema';

/** Room broadcasts after a commit. Fire-and-forget: a missed event is healed by delta sync. */
export abstract class RealtimeEvents {
  abstract goalChanged(sessionId: string, version: number, change: GoalChange): void;
  abstract checkInCreated(sessionId: string, checkIn: CheckIn): void;
  abstract sessionUpdated(session: StudySession): void;
}

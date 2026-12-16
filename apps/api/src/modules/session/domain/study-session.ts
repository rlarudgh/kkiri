import { canCheckIn, canEditGoals, GOAL_EDIT_GRACE_MS } from '@kkiri/domain';
import { DomainError } from '../../../shared/domain/domain-error';

/** Goal tombstones are purged this long after a session ends; older deltas fall back to snapshots. */
export const TOMBSTONE_RETENTION_MS = 7 * 24 * 60 * 60 * 1000;

export interface StudySessionProps {
  id: string;
  studyId: string;
  recurrenceId: string | null;
  startsAt: Date;
  endsAt: Date;
  canceledAt: Date | null;
  /** Incremented on every goal change; the board's sync cursor. */
  goalVersion: number;
}

export interface ScheduleChange {
  startsAt?: Date;
  endsAt?: Date;
  canceled?: boolean;
}

/** One meeting of a study: its time window, cancellation and goal-board version. */
export class StudySession {
  private constructor(private props: StudySessionProps) {}

  static restore(props: StudySessionProps): StudySession {
    return new StudySession({ ...props });
  }

  /** A new one-off session; the end must be after the start. */
  static assertValidWindow(startsAt: Date, endsAt: Date): void {
    if (endsAt <= startsAt)
      throw new DomainError('VALIDATION_FAILED', '종료 시각은 시작 시각 뒤여야 합니다.');
  }

  get id() {
    return this.props.id;
  }
  get studyId() {
    return this.props.studyId;
  }
  get goalVersion() {
    return this.props.goalVersion;
  }

  snapshot(): Readonly<StudySessionProps> {
    return { ...this.props };
  }

  reschedule(change: ScheduleChange, now: Date): void {
    const startsAt = change.startsAt ?? this.props.startsAt;
    const endsAt = change.endsAt ?? this.props.endsAt;
    StudySession.assertValidWindow(startsAt, endsAt);
    const canceledAt =
      change.canceled === undefined
        ? this.props.canceledAt
        : change.canceled
          ? (this.props.canceledAt ?? now)
          : null;
    this.props = { ...this.props, startsAt, endsAt, canceledAt };
  }

  /** Check-in opens 10 minutes before the start and closes at the end. */
  assertCheckInOpen(now: Date): void {
    if (!canCheckIn(this.props, now)) {
      throw new DomainError(
        'CHECK_IN_WINDOW_CLOSED',
        '체크인은 시작 10분 전부터 종료 시각까지 가능합니다.',
      );
    }
  }

  /** Goals stay editable until 24h after the end, unless the session was canceled. */
  assertGoalsEditable(now: Date): void {
    if (!canEditGoals(this.props, now)) {
      throw new DomainError(
        'SESSION_LOCKED',
        `세션이 끝나고 ${GOAL_EDIT_GRACE_MS / 3_600_000}시간이 지나 목표를 바꿀 수 없습니다.`,
      );
    }
  }

  /** Whether deletions may already be purged, so a delta could miss them. */
  tombstonesMayBeGone(now: Date): boolean {
    return now.getTime() > this.props.endsAt.getTime() + TOMBSTONE_RETENTION_MS;
  }
}

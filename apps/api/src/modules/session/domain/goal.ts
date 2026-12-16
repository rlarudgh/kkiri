import { DomainError } from '../../../shared/domain/domain-error';

export const MAX_GOALS_PER_USER = 20;
/** Above this many changes a snapshot is cheaper than a delta. */
export const MAX_DELTA = 500;

export interface GoalProps {
  id: string;
  sessionId: string;
  userId: string;
  content: string;
  position: number;
  doneAt: Date | null;
  /** Session goal version of this goal's last change. */
  version: number;
  /** Tombstone so delta sync can report deletions. */
  deletedAt: Date | null;
  createdAt: Date;
}

export interface GoalEdit {
  content?: string;
  position?: number;
  done?: boolean;
}

/** One member's goal on a session board. Every change takes a new session version. */
export class Goal {
  private constructor(private props: GoalProps) {}

  static restore(props: GoalProps): Goal {
    return new Goal({ ...props });
  }

  /** A member may keep at most MAX_GOALS_PER_USER live goals per session. */
  static assertRoomForAnother(liveGoals: number): void {
    if (liveGoals >= MAX_GOALS_PER_USER) {
      throw new DomainError(
        'VALIDATION_FAILED',
        `목표는 세션당 ${MAX_GOALS_PER_USER}개까지 등록할 수 있습니다.`,
      );
    }
  }

  get id() {
    return this.props.id;
  }
  get sessionId() {
    return this.props.sessionId;
  }
  get isDeleted() {
    return this.props.deletedAt !== null;
  }

  snapshot(): Readonly<GoalProps> {
    return { ...this.props };
  }

  assertOwnedBy(userId: string): void {
    if (this.props.userId !== userId)
      throw new DomainError('FORBIDDEN', '본인 목표만 바꿀 수 있습니다.');
  }

  /** Whether `edit` would mark an open goal done (that counts as activity). */
  completes(edit: GoalEdit): boolean {
    return edit.done === true && this.props.doneAt === null;
  }

  edit(edit: GoalEdit, version: number, now: Date): void {
    const doneAt =
      edit.done === undefined ? this.props.doneAt : edit.done ? (this.props.doneAt ?? now) : null;
    this.props = {
      ...this.props,
      content: edit.content ?? this.props.content,
      position: edit.position ?? this.props.position,
      doneAt,
      version,
    };
  }

  remove(version: number, now: Date): void {
    this.props = { ...this.props, deletedAt: now, version };
  }
}

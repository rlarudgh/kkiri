import { can, type MemberState, type Role, type StudyAction } from '@kkiri/domain';
import { DomainError } from '../../../shared/domain/domain-error';

export interface MembershipProps {
  id: string;
  studyId: string;
  userId: string;
  role: Role;
  status: MemberState;
  appliedMessage: string | null;
  createdAt: Date;
  decidedAt: Date | null;
}

/** A user's relation to one study: application, approval, leaving. */
export class Membership {
  private constructor(private props: MembershipProps) {}

  static restore(props: MembershipProps): Membership {
    return new Membership({ ...props });
  }

  /** Rejects applying again while pending or already a member. */
  static assertCanApply(existing: Membership | null): void {
    if (existing?.props.status === 'approved')
      throw new DomainError('ALREADY_MEMBER', '이미 참여 중인 스터디입니다.');
    if (existing?.props.status === 'pending')
      throw new DomainError('ALREADY_APPLIED', '이미 신청했습니다.');
  }

  get id() {
    return this.props.id;
  }
  get studyId() {
    return this.props.studyId;
  }
  get userId() {
    return this.props.userId;
  }
  get role() {
    return this.props.role;
  }

  snapshot(): Readonly<MembershipProps> {
    return { ...this.props };
  }

  can(action: StudyAction): boolean {
    return can(this.props, action);
  }

  /** A rejected or former member applies again. */
  reapply(message: string | null): void {
    Membership.assertCanApply(this);
    this.props = { ...this.props, status: 'pending', appliedMessage: message, decidedAt: null };
  }

  /** Rejects adding a member to a full study; `approvedCount` must be read under a study lock. */
  static assertHasRoom(approvedCount: number, capacity: number): void {
    if (approvedCount >= capacity) throw new DomainError('STUDY_FULL', '정원이 가득 찼습니다.');
  }

  /** Approves within capacity; `approvedCount` must be read under a lock on the study. */
  approve(now: Date, approvedCount: number, capacity: number): void {
    this.assertPending();
    Membership.assertHasRoom(approvedCount, capacity);
    this.props = { ...this.props, status: 'approved', decidedAt: now };
  }

  /**
   * Joins through an invite link: skips approval from any non-member state
   * (pending, rejected, left) but still respects capacity.
   */
  joinByInvite(now: Date, approvedCount: number, capacity: number): void {
    if (this.props.status === 'approved')
      throw new DomainError('ALREADY_MEMBER', '이미 참여 중인 스터디입니다.');
    Membership.assertHasRoom(approvedCount, capacity);
    this.props = { ...this.props, status: 'approved', decidedAt: now };
  }

  reject(now: Date): void {
    this.assertPending();
    this.props = { ...this.props, status: 'rejected', decidedAt: now };
  }

  /** Owners cannot leave their own study. */
  leave(now: Date): void {
    if (this.props.role === 'owner')
      throw new DomainError('VALIDATION_FAILED', '운영자는 스터디를 떠날 수 없습니다.');
    this.props = { ...this.props, status: 'left', decidedAt: now };
  }

  private assertPending(): void {
    if (this.props.status !== 'pending')
      throw new DomainError('VALIDATION_FAILED', '대기 중인 신청만 처리할 수 있습니다.');
  }
}

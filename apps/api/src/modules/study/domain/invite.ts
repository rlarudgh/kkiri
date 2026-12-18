import { DomainError } from '../../../shared/domain/domain-error';

export interface InviteProps {
  code: string;
  studyId: string;
  expiresAt: Date | null;
  createdAt: Date;
}

/** A shareable link that lets someone join a study without approval. */
export class Invite {
  private constructor(private readonly props: InviteProps) {}

  static restore(props: InviteProps): Invite {
    return new Invite({ ...props });
  }

  /** Expiry date `days` whole days after `now`; null means the link does not expire. */
  static expiryFrom(now: Date, days: number | null): Date | null {
    return days === null ? null : new Date(now.getTime() + days * 24 * 60 * 60 * 1000);
  }

  get code() {
    return this.props.code;
  }
  get studyId() {
    return this.props.studyId;
  }

  snapshot(): Readonly<InviteProps> {
    return { ...this.props };
  }

  assertUsable(now: Date): void {
    if (this.props.expiresAt && this.props.expiresAt <= now)
      throw new DomainError('INVITE_EXPIRED', '만료된 초대 링크예요.');
  }
}

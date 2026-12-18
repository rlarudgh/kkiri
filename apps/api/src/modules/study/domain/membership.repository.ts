import type { Membership } from './membership';

export abstract class MembershipRepository {
  abstract findById(id: string): Promise<Membership | null>;
  abstract find(userId: string, studyId: string): Promise<Membership | null>;
  abstract countApproved(studyId: string): Promise<number>;
  /** A new pending application. */
  abstract createApplication(
    userId: string,
    studyId: string,
    message: string | null,
  ): Promise<Membership>;
  /** A new approved member (invite join). */
  abstract createMember(userId: string, studyId: string, now: Date): Promise<Membership>;
  abstract save(membership: Membership): Promise<Membership>;
}

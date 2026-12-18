import type { Invite } from './invite';

export abstract class InviteRepository {
  abstract find(code: string): Promise<Invite | null>;
  /** Creates an invite with a fresh random code. */
  abstract create(studyId: string, expiresAt: Date | null, now: Date): Promise<Invite>;
  abstract delete(code: string): Promise<void>;
}

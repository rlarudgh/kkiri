import type { UserRole } from '@kkiri/schema';
import type { GithubIdentity, ProfilePatch, User } from './user';

export abstract class UserRepository {
  abstract findById(id: string): Promise<User | null>;
  /** Creates the user on first login, refreshes name/avatar on later ones. */
  abstract upsertFromGithub(identity: GithubIdentity): Promise<User>;
  /** Creates the user if the username is new; never changes an existing one. */
  abstract ensureByUsername(identity: GithubIdentity): Promise<User>;
  abstract updateProfile(id: string, patch: ProfilePatch): Promise<void>;
  abstract setSuspendedAt(id: string, at: Date | null): Promise<void>;
  /** Returns false when no user has that username. */
  abstract setRole(username: string, role: UserRole): Promise<boolean>;
}

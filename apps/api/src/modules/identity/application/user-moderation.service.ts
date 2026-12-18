import { Inject, Injectable } from '@nestjs/common';
import type { UserRole } from '@kkiri/schema';
import { CLOCK, type Clock } from '../../../shared/domain/clock';
import { notFound } from '../../../shared/domain/domain-error';
import { assertMaySuspend } from '../domain/user';
import { UserRepository } from '../domain/user.repository';
import { AuthSessionStore } from './ports/auth-session.store';

/** Admin actions on accounts: suspension and the admin role itself. */
@Injectable()
export class UserModeration {
  constructor(
    private readonly users: UserRepository,
    private readonly sessions: AuthSessionStore,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  /** Suspends and signs the user out everywhere; unsuspending lets them log in again. */
  async setSuspended(userId: string, suspended: boolean): Promise<void> {
    const user = await this.users.findById(userId);
    if (!user) throw notFound('User');
    if (!suspended) {
      await this.users.setSuspendedAt(userId, null);
      return;
    }
    assertMaySuspend(user);
    if (!user.suspendedAt) await this.users.setSuspendedAt(userId, this.clock.now());
    await this.sessions.destroyAll(userId);
  }

  /** Grants or revokes admin (CLI only). False when the username is unknown. */
  setRole(username: string, role: UserRole): Promise<boolean> {
    return this.users.setRole(username, role);
  }
}

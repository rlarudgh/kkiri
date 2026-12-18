import { Injectable } from '@nestjs/common';
import { forbidden } from '../../../shared/domain/domain-error';
import { UserRepository } from '../domain/user.repository';
import type { SessionPlatform } from './ports/auth-session.store';

/**
 * Authorization for the admin console. Re-reads the role on every request, so revoking it
 * (or suspending) takes effect immediately, and accepts only admin console sessions: a
 * normal web or mobile session of an admin cannot call /admin.
 */
@Injectable()
export class AdminAccess {
  constructor(private readonly users: UserRepository) {}

  async requireAdmin(userId: string, platform: SessionPlatform): Promise<void> {
    if (platform !== 'admin') throw forbidden('관리자 콘솔에서 로그인해야 합니다.');
    const user = await this.users.findById(userId);
    if (!user || user.role !== 'admin' || user.suspendedAt) throw forbidden();
  }
}

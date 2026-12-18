import { Inject, Injectable } from '@nestjs/common';
import type {
  AdminStats,
  AdminStudy,
  AdminStudyListQuery,
  AdminUpdateStudyInput,
  AdminUpdateUserInput,
  AdminUser,
  AdminUserListQuery,
  CursorPage,
} from '@kkiri/schema';
import { CLOCK, type Clock } from '../../../shared/domain/clock';
import { notFound } from '../../../shared/domain/domain-error';
import { UserModeration } from '../../identity';
import { StudyModeration } from '../../study';
import { AdminQueries } from './ports/admin.queries';

/**
 * Admin console use cases. Authorization happens before these run (AdminGuard on the
 * controller); writes are delegated to the context that owns the data.
 */
@Injectable()
export class AdminService {
  constructor(
    private readonly queries: AdminQueries,
    private readonly studyModeration: StudyModeration,
    private readonly userModeration: UserModeration,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  stats(): Promise<AdminStats> {
    return this.queries.stats(this.clock.now());
  }

  studies(q: AdminStudyListQuery): Promise<CursorPage<AdminStudy>> {
    return this.queries.studies(q);
  }

  async updateStudy(id: string, input: AdminUpdateStudyInput): Promise<AdminStudy> {
    await this.studyModeration.setStatus(id, input.status);
    return this.found(await this.queries.study(id), 'Study');
  }

  users(q: AdminUserListQuery): Promise<CursorPage<AdminUser>> {
    return this.queries.users(q);
  }

  async updateUser(id: string, input: AdminUpdateUserInput): Promise<AdminUser> {
    await this.userModeration.setSuspended(id, input.suspended);
    return this.found(await this.queries.user(id), 'User');
  }

  private found<T>(value: T | null, what: string): T {
    if (!value) throw notFound(what);
    return value;
  }
}

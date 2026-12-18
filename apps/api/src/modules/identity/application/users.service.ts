import { Inject, Injectable } from '@nestjs/common';
import { toLocalDate } from '@kkiri/domain';
import type { DailyActivity, Me, PublicProfile, UpdateMeInput } from '@kkiri/schema';
import { CLOCK, type Clock } from '../../../shared/domain/clock';
import { notFound } from '../../../shared/domain/domain-error';
import { type User, visibleStreak } from '../domain/user';
import { UserRepository } from '../domain/user.repository';
import { ProfileQueries } from './ports/profile.queries';

const toPublicUser = (u: User) => ({
  id: u.id,
  username: u.username,
  displayName: u.displayName,
  avatarUrl: u.avatarUrl,
});

@Injectable()
export class UsersService {
  constructor(
    private readonly users: UserRepository,
    private readonly queries: ProfileQueries,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  private today(user: User): string {
    return toLocalDate(this.clock.now(), user.timezone);
  }

  async me(userId: string): Promise<Me> {
    const found = await this.queries.me(userId);
    if (!found) throw notFound('User');
    const { user, streak } = found;
    return {
      ...toPublicUser(user),
      role: user.role,
      timezone: user.timezone,
      streak: visibleStreak(streak, this.today(user)),
      createdAt: user.createdAt.toISOString(),
    };
  }

  async update(userId: string, input: UpdateMeInput): Promise<Me> {
    await this.users.updateProfile(userId, input);
    return this.me(userId);
  }

  async profile(username: string): Promise<PublicProfile> {
    const found = await this.queries.profile(username);
    if (!found) throw notFound('User');
    return {
      ...toPublicUser(found.user),
      streak: visibleStreak(found.streak, this.today(found.user)),
      studies: found.studies,
    };
  }

  async activity(username: string, year: number): Promise<DailyActivity[]> {
    const cells = await this.queries.activity(username, year);
    if (!cells) throw notFound('User');
    return cells;
  }
}

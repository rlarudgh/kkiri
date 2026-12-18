import { Injectable } from '@nestjs/common';
import type { UserRole } from '@kkiri/schema';
import type { User as UserRow } from '../../../generated/prisma/client';
import { PrismaDb } from '../../../shared/infrastructure/prisma-unit-of-work';
import type { GithubIdentity, ProfilePatch, User } from '../domain/user';
import { UserRepository } from '../domain/user.repository';

export const toUser = (r: UserRow): User => ({
  id: r.id,
  username: r.username,
  displayName: r.displayName,
  avatarUrl: r.avatarUrl,
  timezone: r.timezone,
  role: r.role,
  suspendedAt: r.suspendedAt,
  createdAt: r.createdAt,
});

@Injectable()
export class PrismaUserRepository extends UserRepository {
  constructor(private readonly db: PrismaDb) {
    super();
  }

  async findById(id: string): Promise<User | null> {
    const row = await this.db.client.user.findUnique({ where: { id } });
    return row ? toUser(row) : null;
  }

  async upsertFromGithub(i: GithubIdentity): Promise<User> {
    const profile = { username: i.username, displayName: i.displayName, avatarUrl: i.avatarUrl };
    return toUser(
      await this.db.client.user.upsert({
        where: { githubId: i.githubId },
        create: { githubId: i.githubId, ...profile },
        update: profile,
      }),
    );
  }

  async ensureByUsername(i: GithubIdentity): Promise<User> {
    return toUser(
      await this.db.client.user.upsert({
        where: { username: i.username },
        create: {
          githubId: i.githubId,
          username: i.username,
          displayName: i.displayName,
          avatarUrl: i.avatarUrl,
        },
        update: {},
      }),
    );
  }

  async updateProfile(id: string, patch: ProfilePatch): Promise<void> {
    await this.db.client.user.update({ where: { id }, data: patch });
  }

  async setSuspendedAt(id: string, at: Date | null): Promise<void> {
    await this.db.client.user.update({ where: { id }, data: { suspendedAt: at } });
  }

  async setRole(username: string, role: UserRole): Promise<boolean> {
    const { count } = await this.db.client.user.updateMany({ where: { username }, data: { role } });
    return count > 0;
  }
}

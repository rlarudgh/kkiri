import { Module } from '@nestjs/common';
import { UserRepository } from './domain/user.repository';
import { AuthService } from './application/auth.service';
import { AuthSessionStore } from './application/ports/auth-session.store';
import { GithubOAuth } from './application/ports/github-oauth';
import { LoginFlowStore } from './application/ports/login-flow.store';
import { ProfileQueries } from './application/ports/profile.queries';
import { UsersService } from './application/users.service';
import { GithubClient } from './infrastructure/github.client';
import { PrismaProfileQueries } from './infrastructure/prisma-profile.queries';
import { PrismaUserRepository } from './infrastructure/prisma-user.repository';
import { RedisAuthSessionStore } from './infrastructure/redis-auth-session.store';
import { RedisLoginFlowStore } from './infrastructure/redis-login-flow.store';
import { AuthController } from './presentation/auth.controller';
import { UsersController } from './presentation/users.controller';

/** Identity context: GitHub login, server sessions and user profiles. */
@Module({
  controllers: [AuthController, UsersController],
  providers: [
    AuthService,
    UsersService,
    { provide: UserRepository, useClass: PrismaUserRepository },
    { provide: ProfileQueries, useClass: PrismaProfileQueries },
    { provide: AuthSessionStore, useClass: RedisAuthSessionStore },
    { provide: LoginFlowStore, useClass: RedisLoginFlowStore },
    { provide: GithubOAuth, useClass: GithubClient },
  ],
  exports: [AuthService],
})
export class IdentityModule {}

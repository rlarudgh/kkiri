import { Module } from '@nestjs/common';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { AuthGuard } from './auth/auth.guard';
import { AuthModule } from './auth/auth.module';
import { ProblemFilter } from './common/problem.filter';
import { RateLimitGuard } from './common/rate-limit.guard';
import { CoreModule } from './core/core.module';
import { HealthController } from './health/health.controller';
import { InfraModule } from './infra/infra.module';
import { MembershipsModule } from './memberships/memberships.module';
import { SessionsModule } from './sessions/sessions.module';
import { StudiesModule } from './studies/studies.module';
import { UsersModule } from './users/users.module';

@Module({
  imports: [
    InfraModule,
    CoreModule,
    AuthModule,
    StudiesModule,
    MembershipsModule,
    SessionsModule,
    UsersModule,
  ],
  controllers: [HealthController],
  providers: [
    // Order matters: authenticate first so the rate limiter can key by user.
    { provide: APP_GUARD, useClass: AuthGuard },
    { provide: APP_GUARD, useClass: RateLimitGuard },
    { provide: APP_FILTER, useClass: ProblemFilter },
  ],
})
export class AppModule {}

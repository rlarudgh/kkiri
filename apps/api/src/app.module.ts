import { Module } from '@nestjs/common';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { AdminModule } from './modules/admin';
import { AuthGuard, IdentityModule } from './modules/identity';
import { SessionModule } from './modules/session';
import { StudyModule } from './modules/study';
import { InfrastructureModule } from './shared/infrastructure/infrastructure.module';
import { HealthController } from './shared/presentation/health.controller';
import { ProblemFilter } from './shared/presentation/problem.filter';
import { RateLimitGuard } from './shared/presentation/rate-limit.guard';

/** API composition root: shared infrastructure + the identity, study, session and admin contexts. */
@Module({
  imports: [InfrastructureModule, IdentityModule, StudyModule, SessionModule, AdminModule],
  controllers: [HealthController],
  providers: [
    // Order matters: authenticate first so the rate limiter can key by user.
    { provide: APP_GUARD, useClass: AuthGuard },
    { provide: APP_GUARD, useClass: RateLimitGuard },
    { provide: APP_FILTER, useClass: ProblemFilter },
  ],
})
export class AppModule {}

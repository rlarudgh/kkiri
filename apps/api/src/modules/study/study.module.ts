import { Module } from '@nestjs/common';
import { MembershipRepository } from './domain/membership.repository';
import { StudyRepository } from './domain/study.repository';
import { MembershipsService } from './application/memberships.service';
import { StudyCache } from './application/ports/study-cache';
import { StudyQueries } from './application/ports/study.queries';
import { StudiesService } from './application/studies.service';
import { StudyAccess } from './application/study-access.service';
import { BullmqStudyCache } from './infrastructure/bullmq-study-cache';
import { PrismaMembershipRepository } from './infrastructure/prisma-membership.repository';
import { PrismaStudyQueries } from './infrastructure/prisma-study.queries';
import { PrismaStudyRepository } from './infrastructure/prisma-study.repository';
import { MembershipsController } from './presentation/memberships.controller';
import { StudiesController } from './presentation/studies.controller';

/** Study context: recruiting, applications, membership and study-level authorization. */
@Module({
  controllers: [StudiesController, MembershipsController],
  providers: [
    StudiesService,
    MembershipsService,
    StudyAccess,
    { provide: StudyRepository, useClass: PrismaStudyRepository },
    { provide: MembershipRepository, useClass: PrismaMembershipRepository },
    { provide: StudyQueries, useClass: PrismaStudyQueries },
    { provide: StudyCache, useClass: BullmqStudyCache },
  ],
  exports: [StudyAccess],
})
export class StudyModule {}

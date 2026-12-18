import { Module } from '@nestjs/common';
import { InviteRepository } from './domain/invite.repository';
import { MembershipRepository } from './domain/membership.repository';
import { StudyRepository } from './domain/study.repository';
import { InvitesService } from './application/invites.service';
import { MembershipsService } from './application/memberships.service';
import { StudyCache } from './application/ports/study-cache';
import { StudyQueries } from './application/ports/study.queries';
import { StudiesService } from './application/studies.service';
import { StudyAccess } from './application/study-access.service';
import { StudyModeration } from './application/study-moderation.service';
import { BullmqStudyCache } from './infrastructure/bullmq-study-cache';
import { PrismaInviteRepository } from './infrastructure/prisma-invite.repository';
import { PrismaMembershipRepository } from './infrastructure/prisma-membership.repository';
import { PrismaStudyQueries } from './infrastructure/prisma-study.queries';
import { PrismaStudyRepository } from './infrastructure/prisma-study.repository';
import { InvitesController } from './presentation/invites.controller';
import { MembershipsController } from './presentation/memberships.controller';
import { StudiesController } from './presentation/studies.controller';

/** Study context: recruiting, applications, invites, membership and study-level authorization. */
@Module({
  controllers: [StudiesController, MembershipsController, InvitesController],
  providers: [
    StudiesService,
    MembershipsService,
    InvitesService,
    StudyAccess,
    StudyModeration,
    { provide: StudyRepository, useClass: PrismaStudyRepository },
    { provide: InviteRepository, useClass: PrismaInviteRepository },
    { provide: MembershipRepository, useClass: PrismaMembershipRepository },
    { provide: StudyQueries, useClass: PrismaStudyQueries },
    { provide: StudyCache, useClass: BullmqStudyCache },
  ],
  exports: [StudyAccess, StudyModeration],
})
export class StudyModule {}

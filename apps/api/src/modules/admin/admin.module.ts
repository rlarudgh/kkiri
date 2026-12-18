import { Module } from '@nestjs/common';
import { IdentityModule } from '../identity';
import { StudyModule } from '../study';
import { AdminService } from './application/admin.service';
import { AdminQueries } from './application/ports/admin.queries';
import { PrismaAdminQueries } from './infrastructure/prisma-admin.queries';
import { AdminController } from './presentation/admin.controller';

/** Admin context: platform overview and moderation for the admin console (apps/admin). */
@Module({
  imports: [IdentityModule, StudyModule],
  controllers: [AdminController],
  providers: [AdminService, { provide: AdminQueries, useClass: PrismaAdminQueries }],
})
export class AdminModule {}

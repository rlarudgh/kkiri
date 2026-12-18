import { Body, Controller, Get, Param, Patch, Query } from '@nestjs/common';
import {
  AdminStudyListQuery,
  AdminUpdateStudyInput,
  AdminUpdateUserInput,
  AdminUserListQuery,
} from '@kkiri/schema';
import { ZodPipe } from '../../../shared/presentation/zod.pipe';
import { AdminOnly } from '../../identity';
import { AdminService } from '../application/admin.service';

/** Admin console API. Every route needs an admin signed in through the admin console. */
@AdminOnly()
@Controller('admin')
export class AdminController {
  constructor(private readonly admin: AdminService) {}

  @Get('stats')
  stats() {
    return this.admin.stats();
  }

  @Get('studies')
  studies(@Query(new ZodPipe(AdminStudyListQuery)) q: AdminStudyListQuery) {
    return this.admin.studies(q);
  }

  @Patch('studies/:id')
  updateStudy(
    @Param('id') id: string,
    @Body(new ZodPipe(AdminUpdateStudyInput)) body: AdminUpdateStudyInput,
  ) {
    return this.admin.updateStudy(id, body);
  }

  @Get('users')
  users(@Query(new ZodPipe(AdminUserListQuery)) q: AdminUserListQuery) {
    return this.admin.users(q);
  }

  @Patch('users/:id')
  updateUser(
    @Param('id') id: string,
    @Body(new ZodPipe(AdminUpdateUserInput)) body: AdminUpdateUserInput,
  ) {
    return this.admin.updateUser(id, body);
  }
}

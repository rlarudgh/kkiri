import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Query,
  UseInterceptors,
} from '@nestjs/common';
import {
  CheckInInput,
  CreateGoalInput,
  CreateRecurrenceInput,
  CreateSessionInput,
  GoalSyncQuery,
  SessionRangeQuery,
  UpdateGoalInput,
  UpdateSessionInput,
} from '@kkiri/schema';
import type { z } from 'zod';
import type { AuthUser } from '../auth/auth-user';
import { CurrentUser } from '../common/decorators';
import { IdempotencyInterceptor } from '../common/idempotency.interceptor';
import { ZodPipe } from '../common/zod.pipe';
import { AccessService } from '../memberships/access.service';
import { CheckInsService } from './check-ins.service';
import { GoalsService } from './goals.service';
import { SessionsService } from './sessions.service';

@Controller()
@UseInterceptors(IdempotencyInterceptor)
export class SessionsController {
  constructor(
    private readonly sessions: SessionsService,
    private readonly goals: GoalsService,
    private readonly checkIns: CheckInsService,
    private readonly access: AccessService,
  ) {}

  @Get('studies/:id/sessions')
  list(
    @CurrentUser() user: AuthUser,
    @Param('id') studyId: string,
    @Query(new ZodPipe(SessionRangeQuery)) range: z.infer<typeof SessionRangeQuery>,
  ) {
    return this.sessions.listForStudy(user.id, studyId, range);
  }

  @Post('studies/:id/sessions')
  create(
    @CurrentUser() user: AuthUser,
    @Param('id') studyId: string,
    @Body(new ZodPipe(CreateSessionInput)) body: CreateSessionInput,
  ) {
    return this.sessions.create(user.id, studyId, body);
  }

  @Post('studies/:id/recurrences')
  createRecurrence(
    @CurrentUser() user: AuthUser,
    @Param('id') studyId: string,
    @Body(new ZodPipe(CreateRecurrenceInput)) body: CreateRecurrenceInput,
  ) {
    return this.sessions.createRecurrence(user.id, studyId, body);
  }

  @Get('me/sessions/upcoming')
  upcoming(@CurrentUser() user: AuthUser) {
    return this.sessions.upcoming(user.id);
  }

  @Get('sessions/:id')
  room(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.sessions.room(user.id, id);
  }

  @Patch('sessions/:id')
  update(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body(new ZodPipe(UpdateSessionInput)) body: UpdateSessionInput,
  ) {
    return this.sessions.update(user.id, id, body);
  }

  @Get('sessions/:id/qr-token')
  qrToken(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.sessions.qrToken(user.id, id);
  }

  @HttpCode(201)
  @Post('sessions/:id/check-ins')
  checkIn(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body(new ZodPipe(CheckInInput)) body: CheckInInput,
  ) {
    return this.checkIns.checkIn(user.id, id, body);
  }

  @Get('sessions/:id/goals')
  async syncGoals(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Query(new ZodPipe(GoalSyncQuery)) q: z.infer<typeof GoalSyncQuery>,
  ) {
    await this.access.requireSession(user.id, id, 'session:join');
    return this.goals.syncSince(id, q.sinceVersion);
  }

  @HttpCode(201)
  @Post('sessions/:id/goals')
  createGoal(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body(new ZodPipe(CreateGoalInput)) body: CreateGoalInput,
  ) {
    return this.goals.create(user.id, id, body);
  }

  @Patch('goals/:id')
  updateGoal(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body(new ZodPipe(UpdateGoalInput)) body: UpdateGoalInput,
  ) {
    return this.goals.update(user.id, id, body);
  }

  @Delete('goals/:id')
  removeGoal(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.goals.remove(user.id, id);
  }
}

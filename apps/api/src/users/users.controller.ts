import { Body, Controller, Get, Param, Patch, Query } from '@nestjs/common';
import { UpdateMeInput } from '@kkiri/schema';
import { z } from 'zod';
import type { AuthUser } from '../auth/auth-user';
import { CurrentUser, Public } from '../common/decorators';
import { ZodPipe } from '../common/zod.pipe';
import { MembershipsService } from '../memberships/memberships.service';
import { UsersService } from './users.service';

const YearQuery = z.object({ year: z.coerce.number().int().min(2020).max(2100) });

@Controller()
export class UsersController {
  constructor(
    private readonly users: UsersService,
    private readonly memberships: MembershipsService,
  ) {}

  @Get('me')
  me(@CurrentUser() user: AuthUser) {
    return this.users.me(user.id);
  }

  @Patch('me')
  update(@CurrentUser() user: AuthUser, @Body(new ZodPipe(UpdateMeInput)) body: UpdateMeInput) {
    return this.users.update(user.id, body);
  }

  @Get('me/memberships')
  myMemberships(@CurrentUser() user: AuthUser) {
    return this.memberships.mine(user.id);
  }

  @Public()
  @Get('users/:username')
  profile(@Param('username') username: string) {
    return this.users.profile(username);
  }

  @Public()
  @Get('users/:username/activity')
  activity(
    @Param('username') username: string,
    @Query(new ZodPipe(YearQuery)) q: z.infer<typeof YearQuery>,
  ) {
    return this.users.activity(username, q.year);
  }
}

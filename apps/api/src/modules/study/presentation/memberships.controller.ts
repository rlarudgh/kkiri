import { Body, Controller, Delete, Get, HttpCode, Param, Patch } from '@nestjs/common';
import { DecideMembershipInput } from '@kkiri/schema';
import { CurrentUser } from '../../../shared/presentation/decorators';
import { ZodPipe } from '../../../shared/presentation/zod.pipe';
import type { AuthUser } from '../../../shared/presentation/auth-user';
import { MembershipsService } from '../application/memberships.service';

@Controller()
export class MembershipsController {
  constructor(private readonly memberships: MembershipsService) {}

  @Get('me/memberships')
  mine(@CurrentUser() user: AuthUser) {
    return this.memberships.mine(user.id);
  }

  @Patch('memberships/:id')
  decide(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body(new ZodPipe(DecideMembershipInput)) body: DecideMembershipInput,
  ) {
    return this.memberships.decide(user.id, id, body);
  }

  @HttpCode(204)
  @Delete('memberships/:id')
  remove(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.memberships.remove(user.id, id);
  }
}

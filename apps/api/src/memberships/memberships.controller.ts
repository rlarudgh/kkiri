import { Body, Controller, Delete, HttpCode, Param, Patch } from '@nestjs/common';
import { DecideMembershipInput } from '@kkiri/schema';
import type { AuthUser } from '../auth/auth-user';
import { CurrentUser } from '../common/decorators';
import { ZodPipe } from '../common/zod.pipe';
import { MembershipsService } from './memberships.service';

@Controller('memberships')
export class MembershipsController {
  constructor(private readonly memberships: MembershipsService) {}

  @Patch(':id')
  decide(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body(new ZodPipe(DecideMembershipInput)) body: DecideMembershipInput,
  ) {
    return this.memberships.decide(user.id, id, body);
  }

  @HttpCode(204)
  @Delete(':id')
  remove(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.memberships.remove(user.id, id);
  }
}

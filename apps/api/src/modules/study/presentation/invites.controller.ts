import { Body, Controller, Delete, Get, HttpCode, Param, Post } from '@nestjs/common';
import { CreateInviteInput, InviteCode } from '@kkiri/schema';
import { CurrentUser, Public, RateLimit } from '../../../shared/presentation/decorators';
import { ZodPipe } from '../../../shared/presentation/zod.pipe';
import type { AuthUser } from '../../../shared/presentation/auth-user';
import { InvitesService } from '../application/invites.service';

const code = new ZodPipe(InviteCode);

@Controller()
export class InvitesController {
  constructor(private readonly invites: InvitesService) {}

  @RateLimit({ limit: 20, windowSec: 3600, by: 'user' })
  @Post('studies/:id/invites')
  create(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body(new ZodPipe(CreateInviteInput)) body: CreateInviteInput,
  ) {
    return this.invites.create(user.id, id, body);
  }

  @Get('studies/:id/invites')
  list(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.invites.list(user.id, id);
  }

  @Public()
  @RateLimit({ limit: 30, windowSec: 60, by: 'ip' })
  @Get('invites/:code')
  preview(@Param('code', code) c: string) {
    return this.invites.preview(c);
  }

  @HttpCode(200)
  @RateLimit({ limit: 10, windowSec: 60, by: 'user' })
  @Post('invites/:code/accept')
  accept(@CurrentUser() user: AuthUser, @Param('code', code) c: string) {
    return this.invites.accept(user.id, c);
  }

  @HttpCode(204)
  @Delete('invites/:code')
  revoke(@CurrentUser() user: AuthUser, @Param('code', code) c: string) {
    return this.invites.revoke(user.id, c);
  }
}

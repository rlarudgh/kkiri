import {
  applyDecorators,
  type CanActivate,
  type ExecutionContext,
  Injectable,
  UseGuards,
} from '@nestjs/common';
import type { Request } from 'express';
import { DomainError } from '../../../shared/domain/domain-error';
import { AdminAccess } from '../application/admin-access.service';

/** Runs after the global AuthGuard, which has already attached `req.user`. */
@Injectable()
export class AdminGuard implements CanActivate {
  constructor(private readonly access: AdminAccess) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const user = ctx.switchToHttp().getRequest<Request>().user;
    if (!user) throw new DomainError('UNAUTHORIZED', '로그인이 필요합니다.');
    await this.access.requireAdmin(user.id, user.platform);
    return true;
  }
}

/** Restricts a controller or route to admins signed in through the admin console. */
export const AdminOnly = () => applyDecorators(UseGuards(AdminGuard));

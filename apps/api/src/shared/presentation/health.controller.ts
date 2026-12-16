import { Controller, Get, HttpException } from '@nestjs/common';
import { HealthCheck } from '../application/health-check';
import { Public } from './decorators';

@Public()
@Controller('health')
export class HealthController {
  constructor(private readonly health: HealthCheck) {}

  @Get('live')
  live() {
    return { ok: true };
  }

  /** Used by deploy health checks: fails if Postgres or Redis is unreachable. */
  @Get('ready')
  async ready() {
    if (await this.health.ready()) return { ok: true };
    throw new HttpException({ code: 'INTERNAL', detail: 'dependency unavailable' }, 503);
  }
}

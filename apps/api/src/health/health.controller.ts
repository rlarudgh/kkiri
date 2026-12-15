import { Controller, Get, HttpException } from "@nestjs/common";
import { Public } from "../common/decorators";
import { PrismaService } from "../infra/prisma.service";
import { RedisService } from "../infra/redis";

@Public()
@Controller("health")
export class HealthController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
  ) {}

  @Get("live")
  live() {
    return { ok: true };
  }

  /** Used by deploy health checks: fails if Postgres or Redis is unreachable. */
  @Get("ready")
  async ready() {
    try {
      await Promise.all([this.prisma.$queryRaw`SELECT 1`, this.redis.ping()]);
      return { ok: true };
    } catch {
      throw new HttpException({ code: "INTERNAL", detail: "dependency unavailable" }, 503);
    }
  }
}

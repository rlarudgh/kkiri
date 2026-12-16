import { Inject, Injectable } from '@nestjs/common';
import { canCheckIn } from '@kkiri/domain';
import type { CheckInInput, CheckInResult } from '@kkiri/schema';
import { AppError } from '../common/app-error';
import { toCheckIn } from '../common/serialize';
import { Prisma } from '../generated/prisma/client';
import { CLOCK, type Clock } from '../infra/clock';
import { PrismaService } from '../infra/prisma.service';
import { AccessService } from '../memberships/access.service';
import { ActivityService } from './activity.service';
import { QrService } from './qr.service';
import { RealtimePublisher } from './realtime/realtime.publisher';

@Injectable()
export class CheckInsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: AccessService,
    private readonly activity: ActivityService,
    private readonly qr: QrService,
    private readonly publisher: RealtimePublisher,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  /** Records attendance once per session (PK constraint) and updates heatmap + streak atomically. */
  async checkIn(userId: string, sessionId: string, input: CheckInInput): Promise<CheckInResult> {
    const { session } = await this.access.requireSession(userId, sessionId, 'session:check-in');
    const now = this.clock.now();
    if (!canCheckIn(session, now)) {
      throw new AppError(
        'CHECK_IN_WINDOW_CLOSED',
        '체크인은 시작 10분 전부터 종료 시각까지 가능합니다.',
      );
    }
    if (input.method === 'qr' && !this.qr.verify(sessionId, input.token, now)) {
      throw new AppError('QR_TOKEN_INVALID', 'QR 코드가 만료되었습니다. 다시 스캔해 주세요.');
    }
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId } });
    try {
      const { checkIn, streak } = await this.prisma.$transaction(async (tx) => {
        const checkIn = await tx.checkIn.create({
          data: { sessionId, userId, method: input.method, checkedAt: now },
          include: { user: true },
        });
        const streak = await this.activity.recordCheckIn(tx, userId, now, user.timezone);
        return { checkIn, streak };
      });
      const dto = toCheckIn(checkIn);
      this.publisher.checkInCreated(sessionId, dto);
      return { checkIn: dto, streak };
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
        throw new AppError('ALREADY_CHECKED_IN', '이미 체크인했습니다.');
      }
      throw e;
    }
  }
}

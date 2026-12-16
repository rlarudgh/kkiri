import { Inject, Injectable } from '@nestjs/common';
import type { CheckInInput, CheckInResult } from '@kkiri/schema';
import { UnitOfWork } from '../../../shared/application/unit-of-work';
import { CLOCK, type Clock } from '../../../shared/domain/clock';
import { DomainError } from '../../../shared/domain/domain-error';
import { CheckInRepository } from '../domain/repositories';
import { ActivityService } from './activity.service';
import { QrTokens } from './ports/qr-tokens';
import { RealtimeEvents } from './ports/realtime-events';
import { SessionQueries } from './ports/session.queries';
import { SessionAccess } from './session-access.service';

@Injectable()
export class CheckInsService {
  constructor(
    private readonly checkIns: CheckInRepository,
    private readonly access: SessionAccess,
    private readonly activity: ActivityService,
    private readonly qr: QrTokens,
    private readonly queries: SessionQueries,
    private readonly events: RealtimeEvents,
    private readonly uow: UnitOfWork,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  /** Records attendance once per session and updates heatmap + streak in the same transaction. */
  async checkIn(userId: string, sessionId: string, input: CheckInInput): Promise<CheckInResult> {
    const { session } = await this.access.requireSession(userId, sessionId, 'session:check-in');
    const now = this.clock.now();
    session.assertCheckInOpen(now);
    if (input.method === 'qr' && !this.qr.verify(sessionId, input.token, now)) {
      throw new DomainError('QR_TOKEN_INVALID', 'QR 코드가 만료되었습니다. 다시 스캔해 주세요.');
    }
    const timezone = await this.queries.timezoneOf(userId);
    const result = await this.uow.run(async () => {
      const checkIn = await this.checkIns.create(sessionId, userId, input.method, now);
      const streak = await this.activity.recordCheckIn(userId, now, timezone);
      return { checkIn, streak };
    });
    this.events.checkInCreated(sessionId, result.checkIn);
    return result;
  }
}

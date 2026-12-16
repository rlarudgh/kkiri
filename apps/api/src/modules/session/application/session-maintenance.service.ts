import { Inject, Injectable } from '@nestjs/common';
import { CLOCK, type Clock } from '../../../shared/domain/clock';
import { RecurrenceRepository, StudySessionRepository } from '../domain/repositories';
import { GoalsService } from './goals.service';

/** Scheduled jobs of the session context (run by the worker). */
@Injectable()
export class SessionMaintenance {
  constructor(
    private readonly sessions: StudySessionRepository,
    private readonly recurrences: RecurrenceRepository,
    private readonly goals: GoalsService,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  /** Extends every active weekly rule's 8-week window. Idempotent. */
  async materializeRecurrences(): Promise<number> {
    let total = 0;
    for (const { recurrence, timezone } of await this.recurrences.allActive()) {
      total += await this.sessions.createForRecurrence(
        recurrence,
        recurrence.upcoming(timezone, this.clock.now()),
      );
    }
    return total;
  }

  purgeGoalTombstones(): Promise<number> {
    return this.goals.purgeTombstones();
  }
}

import { Inject, Injectable } from '@nestjs/common';
import { addDays, expandRecurrence, toLocalDate } from '@kkiri/domain';
import { toLocalDateString } from '../common/serialize';
import type { Recurrence } from '../generated/prisma/client';
import { CLOCK, type Clock } from '../infra/clock';
import { PrismaService } from '../infra/prisma.service';

/** How far ahead concrete sessions exist. */
export const MATERIALIZE_DAYS = 56;

/** Turns weekly rules into StudySession rows. Idempotent thanks to @@unique([recurrenceId, startsAt]). */
@Injectable()
export class RecurrenceService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async materialize(recurrence: Recurrence, timezone: string): Promise<number> {
    const today = toLocalDate(this.clock.now(), timezone);
    const occurrences = expandRecurrence(
      {
        weekdays: recurrence.weekdays,
        startTime: recurrence.startTime,
        durationMin: recurrence.durationMin,
        startsOn: toLocalDateString(recurrence.startsOn),
        until: recurrence.until ? toLocalDateString(recurrence.until) : null,
      },
      timezone,
      today,
      addDays(today, MATERIALIZE_DAYS),
    ).filter((o) => o.startsAt > this.clock.now());
    if (occurrences.length === 0) return 0;
    const { count } = await this.prisma.studySession.createMany({
      data: occurrences.map((o) => ({
        studyId: recurrence.studyId,
        recurrenceId: recurrence.id,
        ...o,
      })),
      skipDuplicates: true,
    });
    return count;
  }

  /** Daily job: extend every active rule's window. */
  async materializeAll(): Promise<number> {
    const rules = await this.prisma.recurrence.findMany({
      where: { study: { status: { not: 'archived' } } },
      include: { study: { select: { timezone: true } } },
    });
    let total = 0;
    for (const r of rules) total += await this.materialize(r, r.study.timezone);
    return total;
  }
}

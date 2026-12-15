import { addDays, weekdayOf, zonedTimeToUtc, type LocalDateString } from './time';

export interface RecurrenceRule {
  weekdays: number[];
  startTime: string;
  durationMin: number;
  startsOn: LocalDateString;
  until: LocalDateString | null;
}

export interface Occurrence {
  startsAt: Date;
  endsAt: Date;
}

/**
 * Concrete sessions of a weekly rule whose local date falls in [from, to].
 * Each occurrence is converted separately so DST changes keep the same local start time.
 */
export function expandRecurrence(
  rule: RecurrenceRule,
  timeZone: string,
  from: LocalDateString,
  to: LocalDateString,
): Occurrence[] {
  const start = from > rule.startsOn ? from : rule.startsOn;
  const end = rule.until !== null && rule.until < to ? rule.until : to;
  const days = new Set(rule.weekdays);
  const out: Occurrence[] = [];
  for (let d = start; d <= end; d = addDays(d, 1)) {
    if (!days.has(weekdayOf(d))) continue;
    const startsAt = zonedTimeToUtc(d, rule.startTime, timeZone);
    out.push({ startsAt, endsAt: new Date(startsAt.getTime() + rule.durationMin * 60_000) });
  }
  return out;
}

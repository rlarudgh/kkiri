/** Local calendar date string, "YYYY-MM-DD". */
export type LocalDateString = string;

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const DAY_MS = 86_400_000;

const formatters = new Map<string, Intl.DateTimeFormat>();

function partsFormatter(timeZone: string): Intl.DateTimeFormat {
  let f = formatters.get(timeZone);
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', {
      timeZone,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    formatters.set(timeZone, f);
  }
  return f;
}

function wallClock(instant: Date, timeZone: string) {
  const parts: Record<string, number> = {};
  for (const p of partsFormatter(timeZone).formatToParts(instant)) {
    if (p.type !== 'literal') parts[p.type] = Number(p.value);
  }
  return parts as {
    year: number;
    month: number;
    day: number;
    hour: number;
    minute: number;
    second: number;
  };
}

const pad = (n: number, w = 2) => String(n).padStart(w, '0');

/**
 * Calendar date of an instant in the given timezone.
 * @example toLocalDate(new Date("2026-12-15T15:30:00Z"), "Asia/Seoul") // "2026-12-16"
 */
export function toLocalDate(instant: Date, timeZone: string): LocalDateString {
  const w = wallClock(instant, timeZone);
  return `${pad(w.year, 4)}-${pad(w.month)}-${pad(w.day)}`;
}

/** Offset of `timeZone` from UTC at `instant`, in milliseconds (KST → +9h). */
export function timezoneOffsetMs(instant: Date, timeZone: string): number {
  const w = wallClock(instant, timeZone);
  const asUtc = Date.UTC(w.year, w.month - 1, w.day, w.hour, w.minute, w.second);
  return asUtc - Math.floor(instant.getTime() / 1000) * 1000;
}

function parseLocalDate(date: LocalDateString): [number, number, number] {
  const m = DATE_RE.exec(date);
  if (!m) throw new RangeError(`Invalid local date: ${date}`);
  return [Number(m[1]), Number(m[2]), Number(m[3])];
}

/** Adds whole days to a local date string. */
export function addDays(date: LocalDateString, days: number): LocalDateString {
  const [y, m, d] = parseLocalDate(date);
  const t = new Date(Date.UTC(y, m - 1, d) + days * DAY_MS);
  return `${pad(t.getUTCFullYear(), 4)}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}`;
}

/** Day of week (0 = Sunday) of a local date string. */
export function weekdayOf(date: LocalDateString): number {
  const [y, m, d] = parseLocalDate(date);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

/**
 * Converts a wall-clock time in `timeZone` to a UTC instant.
 * For times skipped by a DST jump, the result moves forward by the gap
 * (02:30 on a spring-forward day becomes 03:30 local).
 */
export function zonedTimeToUtc(date: LocalDateString, time: string, timeZone: string): Date {
  const [y, m, d] = parseLocalDate(date);
  const tm = /^(\d{2}):(\d{2})$/.exec(time);
  if (!tm) throw new RangeError(`Invalid time: ${time}`);
  const guess = Date.UTC(y, m - 1, d, Number(tm[1]), Number(tm[2]));
  const o1 = timezoneOffsetMs(new Date(guess), timeZone);
  const t1 = guess - o1;
  const o2 = timezoneOffsetMs(new Date(t1), timeZone);
  if (o1 === o2) return new Date(t1);
  const t2 = guess - o2;
  if (timezoneOffsetMs(new Date(t2), timeZone) === o2) return new Date(t2);
  // Neither offset round-trips: the wall time falls in a DST gap. Take the later instant.
  return new Date(Math.max(t1, t2));
}

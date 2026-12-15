const DEFAULT_TZ = 'Asia/Seoul';

/** "12월 15일 (화) 20:00" in the given timezone. */
export function formatDateTime(iso: string, timeZone = DEFAULT_TZ): string {
  return new Intl.DateTimeFormat('ko-KR', {
    timeZone,
    month: 'long',
    day: 'numeric',
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(new Date(iso));
}

/** "20:00" in the given timezone. */
export function formatTime(iso: string, timeZone = DEFAULT_TZ): string {
  return new Intl.DateTimeFormat('ko-KR', {
    timeZone,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(new Date(iso));
}

/** "12월 15일 (화) 20:00–22:00" */
export function formatRange(startIso: string, endIso: string, timeZone = DEFAULT_TZ): string {
  return `${formatDateTime(startIso, timeZone)}–${formatTime(endIso, timeZone)}`;
}

/** mm:ss for countdowns. */
export function formatClock(totalSec: number): string {
  const s = Math.max(0, Math.round(totalSec));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

export const MODE_LABEL = { online: '온라인', offline: '오프라인', hybrid: '온·오프라인' } as const;

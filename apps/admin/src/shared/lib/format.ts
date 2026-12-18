const DATE = new Intl.DateTimeFormat('ko-KR', {
  timeZone: 'Asia/Seoul',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** "2026. 12. 15." in Korean time. */
export const formatDate = (iso: string) => DATE.format(new Date(iso));

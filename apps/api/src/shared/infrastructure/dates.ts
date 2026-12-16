/** "YYYY-MM-DD" for a Postgres DATE column (Prisma returns it at UTC midnight). */
export const toLocalDateString = (d: Date) => d.toISOString().slice(0, 10);
/** Postgres DATE value for a "YYYY-MM-DD" string. */
export const fromLocalDateString = (s: string) => new Date(`${s}T00:00:00.000Z`);

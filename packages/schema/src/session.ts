import { z } from 'zod';
import { Id, IsoDateTime, LocalDate } from './common';
import { PublicUser } from './user';

export const StudySession = z.object({
  id: Id,
  studyId: Id,
  recurrenceId: Id.nullable(),
  startsAt: IsoDateTime,
  endsAt: IsoDateTime,
  canceledAt: IsoDateTime.nullable(),
});
export type StudySession = z.infer<typeof StudySession>;

export const SessionRangeQuery = z
  .object({ from: IsoDateTime, to: IsoDateTime })
  .refine((v) => new Date(v.to).getTime() - new Date(v.from).getTime() <= 92 * 86_400_000, {
    message: 'Range must be 92 days or less',
  });

export const CreateSessionInput = z
  .object({ startsAt: IsoDateTime, endsAt: IsoDateTime })
  .strict()
  .refine((v) => new Date(v.endsAt) > new Date(v.startsAt), {
    message: 'endsAt must be after startsAt',
    path: ['endsAt'],
  });
export type CreateSessionInput = z.infer<typeof CreateSessionInput>;

export const UpdateSessionInput = z
  .object({
    startsAt: IsoDateTime.optional(),
    endsAt: IsoDateTime.optional(),
    canceled: z.boolean().optional(),
  })
  .strict();
export type UpdateSessionInput = z.infer<typeof UpdateSessionInput>;

/** Weekly recurrence in the study's timezone (wall-clock start time). */
export const CreateRecurrenceInput = z
  .object({
    weekdays: z.array(z.number().int().min(0).max(6)).min(1).max(7),
    startTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'HH:mm'),
    durationMin: z.number().int().min(30).max(480),
    startsOn: LocalDate,
    until: LocalDate.nullable().default(null),
  })
  .strict()
  .refine((v) => v.until === null || v.until >= v.startsOn, {
    message: 'until must be on or after startsOn',
    path: ['until'],
  });
export type CreateRecurrenceInput = z.infer<typeof CreateRecurrenceInput>;

export const UpcomingSession = StudySession.extend({
  study: z.object({ id: Id, slug: z.string(), title: z.string() }),
  checkedIn: z.boolean(),
});
export type UpcomingSession = z.infer<typeof UpcomingSession>;

export const CheckInMethod = z.enum(['button', 'qr']);
export type CheckInMethod = z.infer<typeof CheckInMethod>;

export const CheckIn = z.object({
  sessionId: Id,
  user: PublicUser,
  method: CheckInMethod,
  checkedAt: IsoDateTime,
});
export type CheckIn = z.infer<typeof CheckIn>;

export const CheckInInput = z.discriminatedUnion('method', [
  z.object({ method: z.literal('button') }).strict(),
  z.object({ method: z.literal('qr'), token: z.string().min(10).max(100) }).strict(),
]);
export type CheckInInput = z.infer<typeof CheckInInput>;

export const CheckInResult = z.object({
  checkIn: CheckIn,
  streak: z.object({ current: z.number().int(), longest: z.number().int() }),
});
export type CheckInResult = z.infer<typeof CheckInResult>;

export const QrToken = z.object({ token: z.string(), expiresAt: IsoDateTime });
export type QrToken = z.infer<typeof QrToken>;

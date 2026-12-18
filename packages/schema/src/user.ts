import { z } from 'zod';
import { Id, IsoDateTime, LocalDate } from './common';

/** IANA timezone such as "Asia/Seoul". Validated against the runtime's tz database. */
export const Timezone = z.string().refine(
  (tz) => {
    try {
      new Intl.DateTimeFormat('en-US', { timeZone: tz });
      return true;
    } catch {
      return false;
    }
  },
  { message: 'Unknown timezone' },
);

export const PublicUser = z.object({
  id: Id,
  username: z.string(),
  displayName: z.string().nullable(),
  avatarUrl: z.string().nullable(),
});
export type PublicUser = z.infer<typeof PublicUser>;

export const Streak = z.object({
  current: z.number().int(),
  longest: z.number().int(),
  lastActiveDate: LocalDate.nullable(),
});
export type Streak = z.infer<typeof Streak>;

/** Platform-wide role, distinct from a study's owner/member role. */
export const UserRole = z.enum(['user', 'admin']);
export type UserRole = z.infer<typeof UserRole>;

export const Me = PublicUser.extend({
  role: UserRole,
  timezone: z.string(),
  streak: Streak,
  createdAt: IsoDateTime,
});
export type Me = z.infer<typeof Me>;

export const UpdateMeInput = z
  .object({
    timezone: Timezone.optional(),
    displayName: z.string().trim().min(1).max(40).optional(),
  })
  .strict();
export type UpdateMeInput = z.infer<typeof UpdateMeInput>;

export const DailyActivity = z.object({ date: LocalDate, count: z.number().int() });
export type DailyActivity = z.infer<typeof DailyActivity>;

export const PublicProfile = PublicUser.extend({
  streak: Streak,
  studies: z.array(z.object({ slug: z.string(), title: z.string() })),
});
export type PublicProfile = z.infer<typeof PublicProfile>;

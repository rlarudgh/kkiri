import { z } from 'zod';
import { CursorQuery, IsoDateTime } from './common';
import { StudyStatus, StudySummary } from './study';
import { PublicUser, UserRole } from './user';

/** Platform overview for the admin dashboard. Periods end at the request time. */
export const AdminStats = z.object({
  users: z.object({
    total: z.number().int(),
    /** Joined in the last 7 days. */
    new7d: z.number().int(),
    suspended: z.number().int(),
  }),
  studies: z.record(StudyStatus, z.number().int()),
  /** Non-canceled sessions starting in the last 7 days. */
  sessions7d: z.number().int(),
  checkIns7d: z.number().int(),
});
export type AdminStats = z.infer<typeof AdminStats>;

const SearchText = z.string().trim().max(60).optional();

export const AdminStudyListQuery = CursorQuery.extend({
  q: SearchText,
  status: StudyStatus.optional(),
});
export type AdminStudyListQuery = z.infer<typeof AdminStudyListQuery>;

export const AdminStudy = StudySummary.pick({
  id: true,
  slug: true,
  title: true,
  status: true,
  memberCount: true,
  createdAt: true,
}).extend({ owner: z.object({ username: z.string() }).nullable() });
export type AdminStudy = z.infer<typeof AdminStudy>;

export const AdminUserListQuery = CursorQuery.extend({
  q: SearchText,
  suspended: z.stringbool().optional(),
});
export type AdminUserListQuery = z.infer<typeof AdminUserListQuery>;

export const AdminUser = PublicUser.extend({
  role: UserRole,
  suspendedAt: IsoDateTime.nullable(),
  /** Approved memberships in non-archived studies. */
  studyCount: z.number().int(),
  createdAt: IsoDateTime,
});
export type AdminUser = z.infer<typeof AdminUser>;

export const AdminUpdateStudyInput = z.object({ status: StudyStatus }).strict();
export type AdminUpdateStudyInput = z.infer<typeof AdminUpdateStudyInput>;

export const AdminUpdateUserInput = z.object({ suspended: z.boolean() }).strict();
export type AdminUpdateUserInput = z.infer<typeof AdminUpdateUserInput>;

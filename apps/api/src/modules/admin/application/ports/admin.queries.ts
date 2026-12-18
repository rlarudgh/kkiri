import type {
  AdminStats,
  AdminStudy,
  AdminStudyListQuery,
  AdminUser,
  AdminUserListQuery,
  CursorPage,
} from '@kkiri/schema';

/** Read model for the admin console; sees archived studies and suspended users too. */
export abstract class AdminQueries {
  /** Counts over the 7 days before `now`. */
  abstract stats(now: Date): Promise<AdminStats>;
  abstract studies(q: AdminStudyListQuery): Promise<CursorPage<AdminStudy>>;
  abstract study(id: string): Promise<AdminStudy | null>;
  abstract users(q: AdminUserListQuery): Promise<CursorPage<AdminUser>>;
  abstract user(id: string): Promise<AdminUser | null>;
}

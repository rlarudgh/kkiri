import type { StudyListQuery } from '@kkiri/schema';

/** TanStack Query keys, shared so web and mobile invalidate the same entries. */
export const queryKeys = {
  me: () => ['me'] as const,
  myMemberships: () => ['me', 'memberships'] as const,
  upcoming: () => ['me', 'upcoming'] as const,
  studies: (q: Partial<StudyListQuery> = {}) => ['studies', 'list', q] as const,
  study: (slug: string) => ['studies', 'detail', slug] as const,
  members: (studyId: string) => ['studies', studyId, 'members'] as const,
  invites: (studyId: string) => ['studies', studyId, 'invites'] as const,
  studySessions: (studyId: string) => ['studies', studyId, 'sessions'] as const,
  sessionRoom: (id: string) => ['sessions', id, 'room'] as const,
  goalBoard: (id: string) => ['sessions', id, 'goals'] as const,
  profile: (username: string) => ['users', username] as const,
};

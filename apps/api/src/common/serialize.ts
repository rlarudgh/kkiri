import type {
  CheckIn as CheckInDto,
  Goal as GoalDto,
  Membership as MembershipDto,
  PublicUser,
  Study as StudyDto,
  StudySession as SessionDto,
  StudySummary,
} from '@kkiri/schema';
import type {
  CheckIn,
  Goal,
  Membership,
  Study,
  StudySession,
  User,
} from '../generated/prisma/client';

/** "YYYY-MM-DD" for a Postgres DATE column (Prisma returns it at UTC midnight). */
export const toLocalDateString = (d: Date) => d.toISOString().slice(0, 10);
/** Postgres DATE value for a "YYYY-MM-DD" string. */
export const fromLocalDateString = (s: string) => new Date(`${s}T00:00:00.000Z`);

const iso = (d: Date) => d.toISOString();
const isoOrNull = (d: Date | null) => (d ? d.toISOString() : null);

export const toPublicUser = (
  u: Pick<User, 'id' | 'username' | 'displayName' | 'avatarUrl'>,
): PublicUser => ({
  id: u.id,
  username: u.username,
  displayName: u.displayName,
  avatarUrl: u.avatarUrl,
});

export interface StudyExtras {
  memberCount: number;
  owner: Pick<User, 'username' | 'avatarUrl'>;
  nextSessionAt: Date | null;
}

export const toStudy = (s: Study, x: StudyExtras): StudyDto => ({
  id: s.id,
  slug: s.slug,
  title: s.title,
  description: s.description,
  tags: s.tags,
  mode: s.mode,
  region: s.region,
  capacity: s.capacity,
  status: s.status,
  timezone: s.timezone,
  memberCount: x.memberCount,
  owner: { username: x.owner.username, avatarUrl: x.owner.avatarUrl },
  nextSessionAt: isoOrNull(x.nextSessionAt),
  createdAt: iso(s.createdAt),
  updatedAt: iso(s.updatedAt),
});

export const toStudySummary = (
  s: Study,
  x: Pick<StudyExtras, 'memberCount' | 'nextSessionAt'>,
): StudySummary => ({
  id: s.id,
  slug: s.slug,
  title: s.title,
  tags: s.tags,
  mode: s.mode,
  region: s.region,
  capacity: s.capacity,
  status: s.status,
  memberCount: x.memberCount,
  nextSessionAt: isoOrNull(x.nextSessionAt),
  createdAt: iso(s.createdAt),
});

export const toMembership = (m: Membership): MembershipDto => ({
  id: m.id,
  studyId: m.studyId,
  role: m.role,
  status: m.status,
  appliedMessage: m.appliedMessage,
  createdAt: iso(m.createdAt),
  decidedAt: isoOrNull(m.decidedAt),
});

export const toSession = (s: StudySession): SessionDto => ({
  id: s.id,
  studyId: s.studyId,
  recurrenceId: s.recurrenceId,
  startsAt: iso(s.startsAt),
  endsAt: iso(s.endsAt),
  canceledAt: isoOrNull(s.canceledAt),
});

export const toGoal = (g: Goal): GoalDto => ({
  id: g.id,
  sessionId: g.sessionId,
  userId: g.userId,
  content: g.content,
  position: g.position,
  doneAt: isoOrNull(g.doneAt),
  version: g.version,
  createdAt: iso(g.createdAt),
});

export const toCheckIn = (c: CheckIn & { user: User }): CheckInDto => ({
  sessionId: c.sessionId,
  user: toPublicUser(c.user),
  method: c.method,
  checkedAt: iso(c.checkedAt),
});

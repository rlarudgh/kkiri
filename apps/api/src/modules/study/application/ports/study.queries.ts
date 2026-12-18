import type {
  Invite as InviteDto,
  MemberWithStats,
  MyMembership,
  Study as StudyDto,
  StudyListQuery,
  StudySummary,
} from '@kkiri/schema';
import type { StudyProps } from '../../domain/study';

/** Read model for study pages: listings, detail with counts, member stats. */
export abstract class StudyQueries {
  abstract list(q: StudyListQuery): Promise<{ items: StudySummary[]; nextCursor: string | null }>;
  abstract featured(): Promise<StudySummary[]>;
  /** The study with member count, owner and next session. */
  abstract detail(study: Readonly<StudyProps>): Promise<StudyDto>;
  /** Approved members (and pending applicants when `includePending`) with attendance. */
  abstract members(studyId: string, includePending: boolean, now: Date): Promise<MemberWithStats[]>;
  abstract mine(userId: string): Promise<MyMembership[]>;
  /** Invites of a study that have not expired yet, newest first. */
  abstract invites(studyId: string, now: Date): Promise<InviteDto[]>;
}

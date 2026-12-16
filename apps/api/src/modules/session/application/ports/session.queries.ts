import type {
  CheckIn,
  Goal,
  PublicUser,
  StudySession as SessionDto,
  UpcomingSession,
} from '@kkiri/schema';

export interface RoomContents {
  study: { id: string; slug: string; title: string; timezone: string };
  members: PublicUser[];
  goals: Goal[];
  checkIns: CheckIn[];
}

/** Read model for session lists, the room's first paint and presence. */
export abstract class SessionQueries {
  abstract forStudy(studyId: string, from: Date, to: Date): Promise<SessionDto[]>;
  /** Next sessions across the user's studies with their check-in state. */
  abstract upcoming(userId: string, now: Date): Promise<UpcomingSession[]>;
  abstract room(sessionId: string, studyId: string): Promise<RoomContents>;
  abstract users(ids: string[]): Promise<PublicUser[]>;
  abstract timezoneOf(userId: string): Promise<string>;
}

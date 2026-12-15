import { z } from 'zod';
import { Goal } from './goal';
import { MemberRole } from './membership';
import { CheckIn, StudySession } from './session';
import { PublicUser } from './user';

/** Everything the session room needs on first paint. */
export const SessionRoom = z.object({
  session: StudySession,
  study: z.object({ id: z.string(), slug: z.string(), title: z.string(), timezone: z.string() }),
  myRole: MemberRole,
  members: z.array(PublicUser),
  goals: z.array(Goal),
  version: z.number().int(),
  checkIns: z.array(CheckIn),
});
export type SessionRoom = z.infer<typeof SessionRoom>;

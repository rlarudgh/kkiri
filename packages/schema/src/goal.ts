import { z } from 'zod';
import { Id, IsoDateTime } from './common';
import { PublicUser } from './user';

export const Goal = z.object({
  id: Id,
  sessionId: Id,
  userId: Id,
  content: z.string(),
  position: z.number().int(),
  doneAt: IsoDateTime.nullable(),
  version: z.number().int(),
  createdAt: IsoDateTime,
});
export type Goal = z.infer<typeof Goal>;

export const CreateGoalInput = z.object({ content: z.string().trim().min(1).max(200) }).strict();
export type CreateGoalInput = z.infer<typeof CreateGoalInput>;

export const UpdateGoalInput = z
  .object({
    content: z.string().trim().min(1).max(200).optional(),
    done: z.boolean().optional(),
    position: z.number().int().min(0).max(1000).optional(),
  })
  .strict()
  .refine((v) => Object.keys(v).length > 0, { message: 'Nothing to update' });
export type UpdateGoalInput = z.infer<typeof UpdateGoalInput>;

/** One change to the goal board, as broadcast or returned by delta sync. */
export const GoalChange = z.discriminatedUnion('type', [
  z.object({ type: z.literal('upsert'), goal: Goal }),
  z.object({ type: z.literal('delete'), goalId: Id, userId: Id, version: z.number().int() }),
]);
export type GoalChange = z.infer<typeof GoalChange>;

export const GoalMutationResult = z.object({ change: GoalChange, version: z.number().int() });
export type GoalMutationResult = z.infer<typeof GoalMutationResult>;

export const GoalSync = z.discriminatedUnion('mode', [
  z.object({ mode: z.literal('delta'), changes: z.array(GoalChange), version: z.number().int() }),
  z.object({ mode: z.literal('snapshot'), goals: z.array(Goal), version: z.number().int() }),
]);
export type GoalSync = z.infer<typeof GoalSync>;

export const GoalSyncQuery = z.object({ sinceVersion: z.coerce.number().int().min(0).optional() });

export const PresenceMember = PublicUser.extend({ focus: z.enum(['focused', 'idle']) });
export type PresenceMember = z.infer<typeof PresenceMember>;

export const TimerState = z.object({
  phase: z.enum(['focus', 'break']),
  status: z.enum(['running', 'paused']),
  durationSec: z.number().int().min(60).max(7200),
  startedAt: z.number().int().nullable(),
  remainingSec: z.number().int(),
  updatedBy: Id,
  updatedAt: z.number().int(),
});
export type TimerState = z.infer<typeof TimerState>;

export const TimerControlInput = z.object({
  sessionId: Id,
  action: z.enum(['start', 'pause', 'resume', 'reset']),
  phase: z.enum(['focus', 'break']).optional(),
  durationSec: z.number().int().min(60).max(7200).optional(),
});
export type TimerControlInput = z.infer<typeof TimerControlInput>;

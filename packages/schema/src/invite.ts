import { z } from 'zod';
import { Id, IsoDateTime } from './common';
import { Study } from './study';

/** 8-character base62 invite code, used in `/i/[code]` links. */
export const InviteCode = z.string().regex(/^[0-9A-Za-z]{8}$/, 'Invalid invite code');

export const Invite = z.object({
  code: InviteCode,
  studyId: Id,
  expiresAt: IsoDateTime.nullable(),
  createdAt: IsoDateTime,
});
export type Invite = z.infer<typeof Invite>;

/** What an invited person sees before joining. */
export const InvitePreview = z.object({
  code: InviteCode,
  expiresAt: IsoDateTime.nullable(),
  study: Study,
});
export type InvitePreview = z.infer<typeof InvitePreview>;

/** `expiresInDays: null` makes a link that never expires (until revoked). */
export const CreateInviteInput = z
  .object({ expiresInDays: z.number().int().min(1).max(30).nullable().default(7) })
  .strict();
export type CreateInviteInput = z.infer<typeof CreateInviteInput>;

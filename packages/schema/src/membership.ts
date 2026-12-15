import { z } from 'zod';
import { Id, IsoDateTime } from './common';
import { PublicUser } from './user';

export const MemberRole = z.enum(['owner', 'member']);
export type MemberRole = z.infer<typeof MemberRole>;

export const MemberStatus = z.enum(['pending', 'approved', 'rejected', 'left']);
export type MemberStatus = z.infer<typeof MemberStatus>;

export const Membership = z.object({
  id: Id,
  studyId: Id,
  role: MemberRole,
  status: MemberStatus,
  appliedMessage: z.string().nullable(),
  createdAt: IsoDateTime,
  decidedAt: IsoDateTime.nullable(),
});
export type Membership = z.infer<typeof Membership>;

export const MyMembership = Membership.extend({
  study: z.object({ id: Id, slug: z.string(), title: z.string() }),
});
export type MyMembership = z.infer<typeof MyMembership>;

export const MemberWithStats = Membership.extend({
  user: PublicUser,
  attendance: z.object({ attended: z.number().int(), total: z.number().int() }),
});
export type MemberWithStats = z.infer<typeof MemberWithStats>;

export const ApplyInput = z.object({ message: z.string().trim().max(500).optional() }).strict();
export type ApplyInput = z.infer<typeof ApplyInput>;

export const DecideMembershipInput = z
  .object({ status: z.enum(['approved', 'rejected']) })
  .strict();
export type DecideMembershipInput = z.infer<typeof DecideMembershipInput>;

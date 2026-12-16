import type { Membership as MembershipDto } from '@kkiri/schema';
import type { Membership } from '../domain/membership';

export function toMembershipDto(m: Membership): MembershipDto {
  const p = m.snapshot();
  return {
    id: p.id,
    studyId: p.studyId,
    role: p.role,
    status: p.status,
    appliedMessage: p.appliedMessage,
    createdAt: p.createdAt.toISOString(),
    decidedAt: p.decidedAt ? p.decidedAt.toISOString() : null,
  };
}

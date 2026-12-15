export type Role = 'owner' | 'member';
export type MemberState = 'pending' | 'approved' | 'rejected' | 'left';

/** The acting user's relation to a study; null when not a member at all. */
export type Actor = { role: Role; status: MemberState } | null;

export type StudyAction =
  | 'study:edit'
  | 'study:manage-members'
  | 'study:schedule'
  | 'study:view-members'
  | 'session:join'
  | 'session:check-in'
  | 'session:write-goals'
  | 'session:control-timer'
  | 'session:show-qr';

const OWNER_ONLY: ReadonlySet<StudyAction> = new Set([
  'study:edit',
  'study:manage-members',
  'study:schedule',
  'session:control-timer',
  'session:show-qr',
]);

/** Whether `actor` may perform `action` on a study. Only approved memberships grant anything. */
export function can(actor: Actor, action: StudyAction): boolean {
  if (!actor || actor.status !== 'approved') return false;
  if (OWNER_ONLY.has(action)) return actor.role === 'owner';
  return true;
}

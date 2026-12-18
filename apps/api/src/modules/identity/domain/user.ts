import { displayStreak, type StreakState } from '@kkiri/domain';
import type { Streak, UserRole } from '@kkiri/schema';
import { DomainError, forbidden } from '../../../shared/domain/domain-error';

/** Why a login is refused. */
export type LoginDenial = 'ACCOUNT_SUSPENDED' | 'FORBIDDEN';

const DENIAL_MESSAGE: Record<LoginDenial, string> = {
  ACCOUNT_SUSPENDED: '이용이 정지된 계정입니다.',
  FORBIDDEN: '관리자만 로그인할 수 있습니다.',
};

export interface User {
  id: string;
  username: string;
  displayName: string | null;
  avatarUrl: string | null;
  timezone: string;
  role: UserRole;
  suspendedAt: Date | null;
  createdAt: Date;
}

/** Who a GitHub login says the user is. */
export interface GithubIdentity {
  githubId: bigint;
  username: string;
  displayName: string | null;
  avatarUrl: string | null;
}

export type ProfilePatch = Partial<Pick<User, 'displayName' | 'timezone'>>;

/** Suspended users never get a session; the admin console only lets admins in. */
export function loginDenial(user: User, asAdmin: boolean): LoginDenial | null {
  if (user.suspendedAt) return 'ACCOUNT_SUSPENDED';
  if (asAdmin && user.role !== 'admin') return 'FORBIDDEN';
  return null;
}

export function assertMayLogIn(user: User, asAdmin: boolean): void {
  const denied = loginDenial(user, asAdmin);
  if (denied) throw new DomainError(denied, DENIAL_MESSAGE[denied]);
}

/** Admins cannot be suspended (including themselves); revoke the role first. */
export function assertMaySuspend(target: User): void {
  if (target.role === 'admin') throw forbidden('관리자 계정은 정지할 수 없습니다.');
}

/**
 * The streak as shown today: a streak whose last active day is before yesterday reads as 0,
 * even though the stored row only resets on the next check-in.
 */
export function visibleStreak(stored: StreakState | null, today: string): Streak {
  const state = stored ?? { current: 0, longest: 0, lastActiveDate: null };
  return {
    current: displayStreak(state, today),
    longest: state.longest,
    lastActiveDate: state.lastActiveDate,
  };
}

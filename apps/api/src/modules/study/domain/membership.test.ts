import { describe, expect, it } from 'vitest';
import type { DomainError } from '../../../shared/domain/domain-error';
import { Membership, type MembershipProps } from './membership';

const NOW = new Date('2026-12-15T00:00:00.000Z');
const make = (over: Partial<MembershipProps> = {}) =>
  Membership.restore({
    id: 'm1',
    studyId: 's1',
    userId: 'u1',
    role: 'member',
    status: 'pending',
    appliedMessage: null,
    createdAt: new Date(0),
    decidedAt: null,
    ...over,
  });

const code = (fn: () => void) => {
  try {
    fn();
  } catch (e) {
    return (e as DomainError).code;
  }
  return null;
};

describe('Membership', () => {
  it('blocks applying twice or while already a member', () => {
    expect(code(() => Membership.assertCanApply(null))).toBeNull();
    expect(code(() => Membership.assertCanApply(make()))).toBe('ALREADY_APPLIED');
    expect(code(() => Membership.assertCanApply(make({ status: 'approved' })))).toBe(
      'ALREADY_MEMBER',
    );
    expect(code(() => Membership.assertCanApply(make({ status: 'rejected' })))).toBeNull();
  });

  it('lets a rejected or former member apply again', () => {
    const m = make({ status: 'left', decidedAt: NOW });
    m.reapply('다시 해볼게요');
    expect(m.snapshot()).toMatchObject({
      status: 'pending',
      appliedMessage: '다시 해볼게요',
      decidedAt: null,
    });
  });

  it('approves within capacity and only from pending', () => {
    expect(code(() => make().approve(NOW, 5, 5))).toBe('STUDY_FULL');
    const m = make();
    m.approve(NOW, 4, 5);
    expect(m.snapshot()).toMatchObject({ status: 'approved', decidedAt: NOW });
    expect(code(() => m.approve(NOW, 0, 5))).toBe('VALIDATION_FAILED');
    expect(code(() => m.reject(NOW))).toBe('VALIDATION_FAILED');
  });

  it('rejects a pending application', () => {
    const m = make();
    m.reject(NOW);
    expect(m.snapshot().status).toBe('rejected');
  });

  it('does not let the owner leave', () => {
    expect(code(() => make({ role: 'owner', status: 'approved' }).leave(NOW))).toBe(
      'VALIDATION_FAILED',
    );
    const m = make({ status: 'approved' });
    m.leave(NOW);
    expect(m.snapshot()).toMatchObject({ status: 'left', decidedAt: NOW });
  });

  it('grants permissions only to approved members', () => {
    expect(make().can('session:join')).toBe(false);
    expect(make({ status: 'approved' }).can('session:join')).toBe(true);
    expect(make({ status: 'approved' }).can('study:edit')).toBe(false);
    const owner = make({ role: 'owner', status: 'approved' });
    expect(owner.can('study:edit')).toBe(true);
    expect([owner.id, owner.studyId, owner.userId, owner.role]).toEqual([
      'm1',
      's1',
      'u1',
      'owner',
    ]);
  });

  it('joins by invite from any non-member state, within capacity', () => {
    for (const status of ['pending', 'rejected', 'left'] as const) {
      const m = make({ status });
      m.joinByInvite(NOW, 2, 5);
      expect(m.snapshot()).toMatchObject({ status: 'approved', decidedAt: NOW });
    }
    expect(code(() => make({ status: 'approved' }).joinByInvite(NOW, 2, 5))).toBe('ALREADY_MEMBER');
    expect(code(() => make({ status: 'left' }).joinByInvite(NOW, 5, 5))).toBe('STUDY_FULL');
  });

  it('checks room for a brand-new member', () => {
    expect(code(() => Membership.assertHasRoom(4, 5))).toBeNull();
    expect(code(() => Membership.assertHasRoom(5, 5))).toBe('STUDY_FULL');
  });
});

import { describe, expect, it } from 'vitest';
import { can } from './permissions';

describe('can', () => {
  const owner = { role: 'owner', status: 'approved' } as const;
  const member = { role: 'member', status: 'approved' } as const;

  it('lets owners do everything', () => {
    expect(can(owner, 'study:edit')).toBe(true);
    expect(can(owner, 'session:write-goals')).toBe(true);
  });

  it('lets approved members take part but not manage', () => {
    expect(can(member, 'session:check-in')).toBe(true);
    expect(can(member, 'session:join')).toBe(true);
    expect(can(member, 'study:manage-members')).toBe(false);
    expect(can(member, 'session:show-qr')).toBe(false);
  });

  it.each(['pending', 'rejected', 'left'] as const)('denies %s memberships', (status) => {
    expect(can({ role: 'member', status }, 'session:join')).toBe(false);
    expect(can({ role: 'owner', status }, 'study:edit')).toBe(false);
  });

  it('denies non-members', () => {
    expect(can(null, 'session:join')).toBe(false);
  });
});

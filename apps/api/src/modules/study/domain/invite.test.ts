import { describe, expect, it } from 'vitest';
import { DomainError } from '../../../shared/domain/domain-error';
import { Invite } from './invite';

const NOW = new Date('2026-12-15T00:00:00.000Z');
const make = (expiresAt: Date | null) =>
  Invite.restore({ code: 'abcd1234', studyId: 's1', expiresAt, createdAt: NOW });

describe('Invite', () => {
  it('computes expiry in whole days, or none', () => {
    expect(Invite.expiryFrom(NOW, 7)?.toISOString()).toBe('2026-12-22T00:00:00.000Z');
    expect(Invite.expiryFrom(NOW, null)).toBeNull();
  });

  it('is usable until its expiry instant', () => {
    const later = new Date(NOW.getTime() + 1000);
    expect(() => make(null).assertUsable(later)).not.toThrow();
    expect(() => make(later).assertUsable(NOW)).not.toThrow();
    const err = (() => {
      try {
        make(later).assertUsable(later);
      } catch (e) {
        return e;
      }
    })();
    expect(err).toBeInstanceOf(DomainError);
    expect((err as DomainError).code).toBe('INVITE_EXPIRED');
  });
});

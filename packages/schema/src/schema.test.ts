import { describe, expect, it } from 'vitest';
import {
  AdminStats,
  AdminUpdateStudyInput,
  AdminUpdateUserInput,
  AdminUserListQuery,
  CheckInInput,
  CreateRecurrenceInput,
  CreateInviteInput,
  CreateStudyInput,
  InviteCode,
  StudyListQuery,
  UpdateGoalInput,
  UpdateMeInput,
} from './index';

const validStudy = {
  slug: 'react-study',
  title: 'React 모각코',
  description: '매주 화요일 저녁 온라인 모각코입니다.',
  mode: 'online',
  capacity: 8,
};

describe('CreateStudyInput', () => {
  it('normalizes tags and applies defaults', () => {
    const v = CreateStudyInput.parse({ ...validStudy, tags: [' React ', 'Next.js'] });
    expect(v.tags).toEqual(['react', 'next.js']);
    expect(v.timezone).toBe('Asia/Seoul');
    expect(v.region).toBeNull();
  });

  it('requires region for offline studies', () => {
    const r = CreateStudyInput.safeParse({ ...validStudy, mode: 'offline' });
    expect(r.success).toBe(false);
    expect(r.error?.issues[0]?.path).toEqual(['region']);
  });

  it.each(['ab', '-abc', 'abc-', 'ABC', 'a b c'])('rejects slug %s', (slug) => {
    expect(CreateStudyInput.safeParse({ ...validStudy, slug }).success).toBe(false);
  });

  it('rejects unknown fields', () => {
    expect(CreateStudyInput.safeParse({ ...validStudy, ownerId: 'x' }).success).toBe(false);
  });
});

describe('StudyListQuery', () => {
  it('accepts a single tag or repeated tags', () => {
    expect(StudyListQuery.parse({ tag: 'react' }).tag).toEqual(['react']);
    expect(StudyListQuery.parse({ tag: ['react', 'ts'] }).tag).toEqual(['react', 'ts']);
  });

  it('coerces and caps limit', () => {
    expect(StudyListQuery.parse({ limit: '10' }).limit).toBe(10);
    expect(StudyListQuery.parse({}).limit).toBe(20);
    expect(StudyListQuery.safeParse({ limit: '51' }).success).toBe(false);
  });
});

describe('CreateRecurrenceInput', () => {
  const base = { weekdays: [2], startTime: '20:00', durationMin: 120, startsOn: '2026-12-15' };
  it('accepts a weekly rule', () => {
    expect(CreateRecurrenceInput.parse(base).until).toBeNull();
  });
  it('rejects until before startsOn and bad times', () => {
    expect(CreateRecurrenceInput.safeParse({ ...base, until: '2026-12-01' }).success).toBe(false);
    expect(CreateRecurrenceInput.safeParse({ ...base, startTime: '24:00' }).success).toBe(false);
  });
});

describe('misc inputs', () => {
  it('requires a token for QR check-in', () => {
    expect(CheckInInput.safeParse({ method: 'qr' }).success).toBe(false);
    expect(CheckInInput.safeParse({ method: 'button' }).success).toBe(true);
  });
  it('rejects empty goal updates', () => {
    expect(UpdateGoalInput.safeParse({}).success).toBe(false);
  });
  it('validates timezones', () => {
    expect(UpdateMeInput.safeParse({ timezone: 'Asia/Seoul' }).success).toBe(true);
    expect(UpdateMeInput.safeParse({ timezone: 'Mars/Base' }).success).toBe(false);
  });
});

describe('CreateInviteInput', () => {
  it('defaults to a 7-day link and allows no expiry', () => {
    expect(CreateInviteInput.parse({}).expiresInDays).toBe(7);
    expect(CreateInviteInput.parse({ expiresInDays: null }).expiresInDays).toBeNull();
  });

  it('bounds the lifetime to 1-30 whole days', () => {
    expect(CreateInviteInput.safeParse({ expiresInDays: 0 }).success).toBe(false);
    expect(CreateInviteInput.safeParse({ expiresInDays: 31 }).success).toBe(false);
    expect(CreateInviteInput.safeParse({ expiresInDays: 1.5 }).success).toBe(false);
  });
});

describe('InviteCode', () => {
  it('accepts exactly 8 base62 characters', () => {
    expect(InviteCode.safeParse('aZ09bY18').success).toBe(true);
    expect(InviteCode.safeParse('aZ09bY1').success).toBe(false);
    expect(InviteCode.safeParse('aZ09bY1-').success).toBe(false);
  });
});

describe('admin', () => {
  it('parses the suspended filter from a query string', () => {
    expect(AdminUserListQuery.parse({ suspended: 'true' }).suspended).toBe(true);
    expect(AdminUserListQuery.parse({ suspended: 'false' }).suspended).toBe(false);
    expect(AdminUserListQuery.parse({}).suspended).toBeUndefined();
    expect(AdminUserListQuery.safeParse({ suspended: 'maybe' }).success).toBe(false);
    expect(AdminUserListQuery.safeParse({ q: 'x'.repeat(61) }).success).toBe(false);
  });

  it('rejects unknown fields and statuses in updates', () => {
    expect(AdminUpdateStudyInput.safeParse({ status: 'archived' }).success).toBe(true);
    expect(AdminUpdateStudyInput.safeParse({ status: 'deleted' }).success).toBe(false);
    expect(AdminUpdateUserInput.safeParse({ suspended: true, role: 'admin' }).success).toBe(false);
  });

  it('requires a count for every study status', () => {
    const base = { users: { total: 1, new7d: 0, suspended: 0 }, sessions7d: 0, checkIns7d: 0 };
    expect(
      AdminStats.safeParse({ ...base, studies: { recruiting: 1, active: 0, archived: 0 } }).success,
    ).toBe(true);
    expect(AdminStats.safeParse({ ...base, studies: { recruiting: 1 } }).success).toBe(false);
  });
});

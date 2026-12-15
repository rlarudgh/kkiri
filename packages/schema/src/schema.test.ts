import { describe, expect, it } from 'vitest';
import {
  CheckInInput,
  CreateRecurrenceInput,
  CreateStudyInput,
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

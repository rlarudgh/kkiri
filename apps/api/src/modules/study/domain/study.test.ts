import { describe, expect, it } from 'vitest';
import { DomainError } from '../../../shared/domain/domain-error';
import { Study, type StudyProps } from './study';

const props = (over: Partial<StudyProps> = {}): StudyProps => ({
  id: 's1',
  slug: 'react-study',
  title: 'React',
  description: 'desc',
  tags: ['react'],
  mode: 'online',
  region: null,
  capacity: 5,
  status: 'recruiting',
  timezone: 'Asia/Seoul',
  hiddenAt: null,
  createdAt: new Date(0),
  updatedAt: new Date(0),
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

describe('Study', () => {
  it('accepts applications only while recruiting and hides archived studies', () => {
    expect(code(() => Study.restore(props()).assertAcceptsApplications())).toBeNull();
    expect(code(() => Study.restore(props({ status: 'active' })).assertAcceptsApplications())).toBe(
      'STUDY_NOT_RECRUITING',
    );
    expect(
      code(() => Study.restore(props({ status: 'archived' })).assertAcceptsApplications()),
    ).toBe('NOT_FOUND');
  });

  it('requires a region for offline and hybrid studies, using the stored region as fallback', () => {
    const study = Study.restore(props());
    expect(code(() => study.update({ mode: 'offline' }))).toBe('VALIDATION_FAILED');
    study.update({ mode: 'hybrid', region: '서울' });
    expect(study.snapshot()).toMatchObject({ mode: 'hybrid', region: '서울' });
    expect(code(() => study.update({ region: null }))).toBe('VALIDATION_FAILED');
    expect(code(() => study.update({ title: 'React 심화' }))).toBeNull();
  });

  it('remembers the previous slug only when it changes', () => {
    const study = Study.restore(props());
    expect(study.changesSlug({ slug: 'react-study' })).toBe(false);
    study.update({ slug: 'react-study' });
    expect(study.previousSlug).toBeNull();
    expect(study.changesSlug({ slug: 'react-deep' })).toBe(true);
    study.update({ slug: 'react-deep' });
    expect(study.previousSlug).toBe('react-study');
    expect(study.slug).toBe('react-deep');
  });

  it('ignores undefined fields and keeps snapshots isolated', () => {
    const study = Study.restore(props());
    study.update({ title: undefined, capacity: 8 });
    const snap = study.snapshot();
    snap.tags.push('mutated');
    expect(study.snapshot()).toMatchObject({ title: 'React', capacity: 8, tags: ['react'] });
    expect([study.id, study.capacity, study.timezone, study.isArchived]).toEqual([
      's1',
      8,
      'Asia/Seoul',
      false,
    ]);
  });

  it('keeps an admin-archived study on hold until an admin restores it', () => {
    const study = Study.restore(props());
    study.moderate('archived', new Date(1000));
    expect(study.snapshot()).toMatchObject({ status: 'archived', hiddenAt: new Date(1000) });
    expect(code(() => study.update({ status: 'recruiting' }))).toBe('FORBIDDEN');
    expect(code(() => study.update({ title: 'Renamed', status: 'archived' }))).toBeNull();

    study.moderate('archived', new Date(2000));
    expect(study.snapshot().hiddenAt).toEqual(new Date(1000));
    study.moderate('recruiting', new Date(3000));
    expect(study.snapshot()).toMatchObject({ status: 'recruiting', hiddenAt: null });
    expect(code(() => study.update({ status: 'active' }))).toBeNull();
  });

  it('lets an owner archive and reopen their own study', () => {
    const study = Study.restore(props());
    study.update({ status: 'archived' });
    expect(code(() => study.update({ status: 'recruiting' }))).toBeNull();
  });
});

import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createTestApp, studyInput, type TestApp } from './app';

let t: TestApp;
beforeAll(async () => {
  t = await createTestApp();
});
afterAll(() => t.close());
beforeEach(() => t.reset());

async function createStudy(
  auth: { authorization: string },
  slug: string,
  extra: Record<string, unknown> = {},
) {
  const res = await t
    .http()
    .post('/v1/studies')
    .set(auth)
    .send(studyInput(slug, extra))
    .expect(201);
  return res.body as { id: string; slug: string };
}

describe('studies', () => {
  it('creates a study with the creator as owner and queues revalidation', async () => {
    const owner = await t.login('owner');
    const study = await createStudy(owner.auth, 'react-study');
    const pub = await t.http().get('/v1/studies/react-study').expect(200);
    expect(pub.body).toMatchObject({
      slug: 'react-study',
      memberCount: 1,
      owner: { username: 'owner' },
    });
    const waiting = await t.redis.keys('kkiri-test:revalidate:*');
    expect(waiting.length).toBeGreaterThan(0);
    expect(study.id).toBeTruthy();
  });

  it('rejects duplicate slugs and invalid input', async () => {
    const owner = await t.login('owner');
    await createStudy(owner.auth, 'react-study');
    const dup = await t
      .http()
      .post('/v1/studies')
      .set(owner.auth)
      .send(studyInput('react-study'))
      .expect(409);
    expect(dup.body.code).toBe('SLUG_TAKEN');
    await t
      .http()
      .post('/v1/studies')
      .set(owner.auth)
      .send(studyInput('x', { mode: 'offline' }))
      .expect(400);
  });

  it('lists with tag/mode filters and stable cursor pagination', async () => {
    const owner = await t.login('owner');
    for (let i = 0; i < 5; i++) {
      t.clock.advance(1000);
      await createStudy(owner.auth, `study-${i}`, { tags: i % 2 ? ['react'] : ['go'] });
    }
    const page1 = await t.http().get('/v1/studies?limit=2').expect(200);
    expect(page1.body.items.map((s: { slug: string }) => s.slug)).toEqual(['study-4', 'study-3']);
    const page2 = await t
      .http()
      .get(`/v1/studies?limit=2&cursor=${page1.body.nextCursor}`)
      .expect(200);
    expect(page2.body.items.map((s: { slug: string }) => s.slug)).toEqual(['study-2', 'study-1']);
    const page3 = await t
      .http()
      .get(`/v1/studies?limit=2&cursor=${page2.body.nextCursor}`)
      .expect(200);
    expect(page3.body).toMatchObject({ items: [{ slug: 'study-0' }], nextCursor: null });

    const react = await t.http().get('/v1/studies?tag=react').expect(200);
    expect(react.body.items.map((s: { slug: string }) => s.slug)).toEqual(['study-3', 'study-1']);
    const none = await t.http().get('/v1/studies?mode=offline').expect(200);
    expect(none.body.items).toEqual([]);
    const garbage = await t.http().get('/v1/studies?cursor=not-a-cursor').expect(200);
    expect(garbage.body.items).toHaveLength(5);
    const featured = await t.http().get('/v1/studies/featured').expect(200);
    expect(featured.body).toHaveLength(5);
  });

  it('redirects old slugs after a rename and blocks non-owners from editing', async () => {
    const owner = await t.login('owner');
    const other = await t.login('other');
    const study = await createStudy(owner.auth, 'old-slug');
    await t
      .http()
      .patch(`/v1/studies/${study.id}`)
      .set(other.auth)
      .send({ title: 'hacked' })
      .expect(403);
    await t
      .http()
      .patch(`/v1/studies/${study.id}`)
      .set(owner.auth)
      .send({ slug: 'new-slug' })
      .expect(200);
    const moved = await t.http().get('/v1/studies/old-slug').expect(301);
    expect(moved.headers.location).toBe('/v1/studies/new-slug');
    await t.http().get('/v1/studies/missing').expect(404);
    await t
      .http()
      .patch(`/v1/studies/${study.id}`)
      .set(owner.auth)
      .send({ mode: 'offline' })
      .expect(400);
  });
});

describe('applications and memberships', () => {
  it('runs apply → approve → member list with attendance', async () => {
    const owner = await t.login('owner');
    const applicant = await t.login('applicant');
    const study = await createStudy(owner.auth, 'react-study', { capacity: 2 });

    const app = await t
      .http()
      .post(`/v1/studies/${study.id}/applications`)
      .set(applicant.auth)
      .send({ message: 'hi' })
      .expect(201);
    expect(app.body.status).toBe('pending');
    const dup = await t
      .http()
      .post(`/v1/studies/${study.id}/applications`)
      .set(applicant.auth)
      .send({})
      .expect(409);
    expect(dup.body.code).toBe('ALREADY_APPLIED');

    await t
      .http()
      .patch(`/v1/memberships/${app.body.id}`)
      .set(applicant.auth)
      .send({ status: 'approved' })
      .expect(403);
    await t
      .http()
      .patch(`/v1/memberships/${app.body.id}`)
      .set(owner.auth)
      .send({ status: 'approved' })
      .expect(200);

    const members = await t
      .http()
      .get(`/v1/studies/${study.id}/members`)
      .set(owner.auth)
      .expect(200);
    expect(members.body).toHaveLength(2);
    expect(members.body[0].attendance).toEqual({ attended: 0, total: 0 });

    const mine = await t.http().get('/v1/me/memberships').set(applicant.auth).expect(200);
    expect(mine.body[0]).toMatchObject({ status: 'approved', study: { slug: 'react-study' } });
  });

  it('enforces capacity on approval', async () => {
    const owner = await t.login('owner');
    const study = await createStudy(owner.auth, 'tiny', { capacity: 2 });
    const ids: string[] = [];
    for (const name of ['a1', 'a2']) {
      const u = await t.login(name);
      const r = await t
        .http()
        .post(`/v1/studies/${study.id}/applications`)
        .set(u.auth)
        .send({})
        .expect(201);
      ids.push(r.body.id);
    }
    await t
      .http()
      .patch(`/v1/memberships/${ids[0]}`)
      .set(owner.auth)
      .send({ status: 'approved' })
      .expect(200);
    const full = await t
      .http()
      .patch(`/v1/memberships/${ids[1]}`)
      .set(owner.auth)
      .send({ status: 'approved' })
      .expect(409);
    expect(full.body.code).toBe('STUDY_FULL');
    await t
      .http()
      .patch(`/v1/memberships/${ids[1]}`)
      .set(owner.auth)
      .send({ status: 'rejected' })
      .expect(200);
    await t
      .http()
      .patch(`/v1/memberships/${ids[1]}`)
      .set(owner.auth)
      .send({ status: 'approved' })
      .expect(400);
  });

  it('lets members leave and re-apply, but not owners', async () => {
    const owner = await t.login('owner');
    const m = await t.login('member');
    const study = await createStudy(owner.auth, 'leave-test');
    const app = await t
      .http()
      .post(`/v1/studies/${study.id}/applications`)
      .set(m.auth)
      .send({})
      .expect(201);
    await t
      .http()
      .patch(`/v1/memberships/${app.body.id}`)
      .set(owner.auth)
      .send({ status: 'approved' })
      .expect(200);
    const again = await t
      .http()
      .post(`/v1/studies/${study.id}/applications`)
      .set(m.auth)
      .send({})
      .expect(409);
    expect(again.body.code).toBe('ALREADY_MEMBER');
    await t.http().delete(`/v1/memberships/${app.body.id}`).set(m.auth).expect(204);
    await t.http().post(`/v1/studies/${study.id}/applications`).set(m.auth).send({}).expect(201);

    const ownerMembership = await t.prisma.membership.findFirstOrThrow({
      where: { role: 'owner' },
    });
    await t.http().delete(`/v1/memberships/${ownerMembership.id}`).set(owner.auth).expect(400);
    await t.http().delete(`/v1/memberships/${ownerMembership.id}`).set(m.auth).expect(403);
  });

  it('refuses applications to studies that are not recruiting', async () => {
    const owner = await t.login('owner');
    const u = await t.login('late');
    const study = await createStudy(owner.auth, 'closed');
    await t
      .http()
      .patch(`/v1/studies/${study.id}`)
      .set(owner.auth)
      .send({ status: 'active' })
      .expect(200);
    const res = await t
      .http()
      .post(`/v1/studies/${study.id}/applications`)
      .set(u.auth)
      .send({})
      .expect(409);
    expect(res.body.code).toBe('STUDY_NOT_RECRUITING');
  });
});

describe('public profiles', () => {
  it('shows a profile and yearly activity', async () => {
    const owner = await t.login('owner');
    await createStudy(owner.auth, 'profile-study');
    const res = await t.http().get('/v1/users/owner').expect(200);
    expect(res.body).toMatchObject({
      username: 'owner',
      studies: [{ slug: 'profile-study' }],
      streak: { current: 0 },
    });
    await t.http().get('/v1/users/owner/activity?year=2026').expect(200, []);
    await t.http().get('/v1/users/nobody').expect(404);
  });
});

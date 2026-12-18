import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createTestApp, studyInput, type TestApp } from './app';

let t: TestApp;
beforeAll(async () => {
  t = await createTestApp();
});
afterAll(() => t.close());
beforeEach(() => t.reset());

type Auth = { authorization: string };

async function setup(extra: Record<string, unknown> = {}) {
  const owner = await t.login('owner');
  const res = await t
    .http()
    .post('/v1/studies')
    .set(owner.auth)
    .send(studyInput('invite-study', extra))
    .expect(201);
  return { owner, studyId: (res.body as { id: string }).id };
}

const createInvite = async (auth: Auth, studyId: string, body: Record<string, unknown> = {}) =>
  (await t.http().post(`/v1/studies/${studyId}/invites`).set(auth).send(body).expect(201)).body as {
    code: string;
    expiresAt: string | null;
  };

describe('invites', () => {
  it('lets the owner create a 7-day link that previews publicly and lists until it expires', async () => {
    const { owner, studyId } = await setup();
    const invite = await createInvite(owner.auth, studyId);
    expect(invite.code).toMatch(/^[0-9A-Za-z]{8}$/);
    expect(invite.expiresAt).toBe('2026-12-22T11:00:00.000Z');

    const preview = await t.http().get(`/v1/invites/${invite.code}`).expect(200);
    expect(preview.body).toMatchObject({
      code: invite.code,
      study: { id: studyId, slug: 'invite-study', memberCount: 1 },
    });

    const list = await t.http().get(`/v1/studies/${studyId}/invites`).set(owner.auth).expect(200);
    expect(list.body.map((i: { code: string }) => i.code)).toEqual([invite.code]);

    t.clock.advance(7 * 24 * 60 * 60 * 1000);
    const late = await t.login('late');
    const expired = await t
      .http()
      .post(`/v1/invites/${invite.code}/accept`)
      .set(late.auth)
      .expect(410);
    expect(expired.body.code).toBe('INVITE_EXPIRED');
    expect(await t.prisma.membership.count({ where: { studyId } })).toBe(1);
    const gone = await t.http().get(`/v1/invites/${invite.code}`).expect(410);
    expect(gone.body.code).toBe('INVITE_EXPIRED');
    const after = await t.http().get(`/v1/studies/${studyId}/invites`).set(owner.auth).expect(200);
    expect(after.body).toEqual([]);
  });

  it('joins without approval, even when recruiting is closed', async () => {
    const { owner, studyId } = await setup();
    await t
      .http()
      .patch(`/v1/studies/${studyId}`)
      .set(owner.auth)
      .send({ status: 'active' })
      .expect(200);
    const { code } = await createInvite(owner.auth, studyId, { expiresInDays: null });
    const guest = await t.login('guest');

    const joined = await t.http().post(`/v1/invites/${code}/accept`).set(guest.auth).expect(200);
    expect(joined.body).toMatchObject({
      studyId,
      role: 'member',
      status: 'approved',
      study: { slug: 'invite-study' },
    });
    const again = await t.http().post(`/v1/invites/${code}/accept`).set(guest.auth).expect(409);
    expect(again.body.code).toBe('ALREADY_MEMBER');

    const members = await t
      .http()
      .get(`/v1/studies/${studyId}/members`)
      .set(guest.auth)
      .expect(200);
    expect(members.body).toHaveLength(2);
  });

  it('turns a pending application or a former member into a member', async () => {
    const { owner, studyId } = await setup();
    const { code } = await createInvite(owner.auth, studyId);
    const applicant = await t.login('applicant');
    await t
      .http()
      .post(`/v1/studies/${studyId}/applications`)
      .set(applicant.auth)
      .send({})
      .expect(201);
    const joined = await t.http().post(`/v1/invites/${code}/accept`).set(applicant.auth);
    expect(joined.status).toBe(200);
    expect(joined.body.status).toBe('approved');

    await t.http().delete(`/v1/memberships/${joined.body.id}`).set(applicant.auth).expect(204);
    const back = await t.http().post(`/v1/invites/${code}/accept`).set(applicant.auth).expect(200);
    expect(back.body).toMatchObject({ id: joined.body.id, status: 'approved' });
  });

  it('respects capacity', async () => {
    const { owner, studyId } = await setup({ capacity: 2 });
    const { code } = await createInvite(owner.auth, studyId);
    const first = await t.login('first');
    const second = await t.login('second');
    await t.http().post(`/v1/invites/${code}/accept`).set(first.auth).expect(200);
    const full = await t.http().post(`/v1/invites/${code}/accept`).set(second.auth).expect(409);
    expect(full.body.code).toBe('STUDY_FULL');
  });

  it('only lets the owner create, list and revoke', async () => {
    const { owner, studyId } = await setup();
    const { code } = await createInvite(owner.auth, studyId);
    const member = await t.login('member');
    await t.http().post(`/v1/invites/${code}/accept`).set(member.auth).expect(200);

    await t.http().post(`/v1/studies/${studyId}/invites`).send({}).expect(401);
    await t.http().post(`/v1/studies/${studyId}/invites`).set(member.auth).send({}).expect(403);
    await t.http().get(`/v1/studies/${studyId}/invites`).set(member.auth).expect(403);
    await t.http().delete(`/v1/invites/${code}`).set(member.auth).expect(403);
    const otherOwner = await t.login('other-owner');
    await t
      .http()
      .post('/v1/studies')
      .set(otherOwner.auth)
      .send(studyInput('other-study'))
      .expect(201);
    await t.http().delete(`/v1/invites/${code}`).set(otherOwner.auth).expect(403);
    await t
      .http()
      .post(`/v1/studies/${studyId}/invites`)
      .set(owner.auth)
      .send({ expiresInDays: 90 })
      .expect(400);

    await t.http().delete(`/v1/invites/${code}`).set(owner.auth).expect(204);
    await t.http().get(`/v1/invites/${code}`).expect(404);
    const outsider = await t.login('outsider');
    await t.http().post(`/v1/invites/${code}/accept`).set(outsider.auth).expect(404);
  });

  it('requires login to accept and hides archived studies', async () => {
    const { owner, studyId } = await setup();
    const { code } = await createInvite(owner.auth, studyId);
    await t.http().post(`/v1/invites/${code}/accept`).expect(401);
    await t.http().get('/v1/invites/not-a-code!').expect(400);

    await t
      .http()
      .patch(`/v1/studies/${studyId}`)
      .set(owner.auth)
      .send({ status: 'archived' })
      .expect(200);
    await t.http().get(`/v1/invites/${code}`).expect(404);
  });
});

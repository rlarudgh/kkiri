import { studyInput, type TestApp } from './app';

type Auth = { authorization: string };

/** Owner + approved member + one session starting at 20:00 KST on 2026-12-15. */
export async function sessionFixture(t: TestApp) {
  const owner = await t.login('owner');
  const member = await t.login('member');
  const outsider = await t.login('outsider');
  const study = (
    await t.http().post('/v1/studies').set(owner.auth).send(studyInput('room-study')).expect(201)
  ).body as {
    id: string;
  };
  const app = await t
    .http()
    .post(`/v1/studies/${study.id}/applications`)
    .set(member.auth)
    .send({})
    .expect(201);
  await t
    .http()
    .patch(`/v1/memberships/${app.body.id}`)
    .set(owner.auth)
    .send({ status: 'approved' })
    .expect(200);
  const session = (
    await t
      .http()
      .post(`/v1/studies/${study.id}/sessions`)
      .set(owner.auth)
      .send({ startsAt: '2026-12-15T11:00:00.000Z', endsAt: '2026-12-15T13:00:00.000Z' })
      .expect(201)
  ).body as { id: string };
  return { owner, member, outsider, study, session };
}

export const addGoal = async (t: TestApp, auth: Auth, sessionId: string, content: string) =>
  (await t.http().post(`/v1/sessions/${sessionId}/goals`).set(auth).send({ content }).expect(201))
    .body as {
    version: number;
    change: { type: 'upsert'; goal: { id: string } };
  };

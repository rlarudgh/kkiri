import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { SessionMaintenance } from '../src/modules/session';
import { QrTokens } from '../src/modules/session/application/ports/qr-tokens';
import { createTestApp, type TestApp } from './app';
import { addGoal, sessionFixture } from './fixtures';

let t: TestApp;
beforeAll(async () => {
  t = await createTestApp();
});
afterAll(() => t.close());
beforeEach(() => t.reset());

describe('schedule', () => {
  it('materializes 8 weeks of a weekly rule and lists them for members only', async () => {
    const { owner, member, outsider, study } = await sessionFixture(t);
    const rule = { weekdays: [2, 4], startTime: '20:00', durationMin: 120, startsOn: '2026-12-15' };
    const res = await t
      .http()
      .post(`/v1/studies/${study.id}/recurrences`)
      .set(owner.auth)
      .send(rule)
      .expect(201);
    // "now" is 20:00 KST Tue Dec 15, so that occurrence is already started and skipped.
    expect(res.body.created).toBe(16);
    await t
      .http()
      .post(`/v1/studies/${study.id}/recurrences`)
      .set(member.auth)
      .send(rule)
      .expect(403);

    const range = 'from=2026-12-15T00:00:00Z&to=2026-12-31T00:00:00Z';
    const list = await t
      .http()
      .get(`/v1/studies/${study.id}/sessions?${range}`)
      .set(member.auth)
      .expect(200);
    expect(list.body[1].startsAt).toBe('2026-12-17T11:00:00.000Z');
    await t.http().get(`/v1/studies/${study.id}/sessions?${range}`).set(outsider.auth).expect(403);
    await t
      .http()
      .get(`/v1/studies/${study.id}/sessions?from=2026-01-01T00:00:00Z&to=2026-12-31T00:00:00Z`)
      .set(member.auth)
      .expect(400);
  });

  it('returns the session room only to members and lets the owner cancel', async () => {
    const { owner, member, outsider, session } = await sessionFixture(t);
    const room = await t.http().get(`/v1/sessions/${session.id}`).set(member.auth).expect(200);
    expect(room.body).toMatchObject({
      myRole: 'member',
      version: 0,
      goals: [],
      study: { slug: 'room-study' },
    });
    expect(room.body.members).toHaveLength(2);
    await t.http().get(`/v1/sessions/${session.id}`).set(outsider.auth).expect(403);
    await t.http().get('/v1/sessions/missing').set(member.auth).expect(404);

    await t
      .http()
      .patch(`/v1/sessions/${session.id}`)
      .set(member.auth)
      .send({ canceled: true })
      .expect(403);
    const canceled = await t
      .http()
      .patch(`/v1/sessions/${session.id}`)
      .set(owner.auth)
      .send({ canceled: true })
      .expect(200);
    expect(canceled.body.canceledAt).not.toBeNull();
    await t
      .http()
      .patch(`/v1/sessions/${session.id}`)
      .set(owner.auth)
      .send({ endsAt: '2026-12-15T10:00:00.000Z' })
      .expect(400);
  });

  it('lists upcoming sessions with check-in state', async () => {
    const { member, session } = await sessionFixture(t);
    const before = await t.http().get('/v1/me/sessions/upcoming').set(member.auth).expect(200);
    expect(before.body).toMatchObject([
      { id: session.id, checkedIn: false, study: { slug: 'room-study' } },
    ]);
    await t
      .http()
      .post(`/v1/sessions/${session.id}/check-ins`)
      .set(member.auth)
      .send({ method: 'button' })
      .expect(201);
    const after = await t.http().get('/v1/me/sessions/upcoming').set(member.auth).expect(200);
    expect(after.body[0].checkedIn).toBe(true);
  });
});

describe('check-in', () => {
  it('allows one check-in inside the window and updates streak + heatmap', async () => {
    const { member, session } = await sessionFixture(t);
    t.clock.set('2026-12-15T10:49:00.000Z');
    const early = await t
      .http()
      .post(`/v1/sessions/${session.id}/check-ins`)
      .set(member.auth)
      .send({ method: 'button' })
      .expect(422);
    expect(early.body.code).toBe('CHECK_IN_WINDOW_CLOSED');

    t.clock.set('2026-12-15T10:55:00.000Z');
    const ok = await t
      .http()
      .post(`/v1/sessions/${session.id}/check-ins`)
      .set(member.auth)
      .send({ method: 'button' })
      .expect(201);
    expect(ok.body.streak).toEqual({ current: 1, longest: 1 });
    const dup = await t
      .http()
      .post(`/v1/sessions/${session.id}/check-ins`)
      .set(member.auth)
      .send({ method: 'button' })
      .expect(409);
    expect(dup.body.code).toBe('ALREADY_CHECKED_IN');

    const me = await t.http().get('/v1/me').set(member.auth).expect(200);
    expect(me.body.streak).toMatchObject({ current: 1, lastActiveDate: '2026-12-15' });
    const activity = await t.http().get('/v1/users/member/activity?year=2026').expect(200);
    expect(activity.body).toEqual([{ date: '2026-12-15', count: 1 }]);
  });

  it('extends the streak on consecutive local days', async () => {
    const { owner, member, study } = await sessionFixture(t);
    const next = await t
      .http()
      .post(`/v1/studies/${study.id}/sessions`)
      .set(owner.auth)
      .send({ startsAt: '2026-12-16T11:00:00.000Z', endsAt: '2026-12-16T13:00:00.000Z' })
      .expect(201);
    const first = (await t.http().get('/v1/me/sessions/upcoming').set(member.auth)).body[0]
      .id as string;
    await t
      .http()
      .post(`/v1/sessions/${first}/check-ins`)
      .set(member.auth)
      .send({ method: 'button' })
      .expect(201);
    t.clock.set('2026-12-16T11:30:00.000Z');
    const r = await t
      .http()
      .post(`/v1/sessions/${next.body.id}/check-ins`)
      .set(member.auth)
      .send({ method: 'button' })
      .expect(201);
    expect(r.body.streak).toEqual({ current: 2, longest: 2 });
  });

  it('accepts the rotating QR token from the owner screen only', async () => {
    const { owner, member, session } = await sessionFixture(t);
    await t.http().get(`/v1/sessions/${session.id}/qr-token`).set(member.auth).expect(403);
    const qr = await t
      .http()
      .get(`/v1/sessions/${session.id}/qr-token`)
      .set(owner.auth)
      .expect(200);
    const bad = await t
      .http()
      .post(`/v1/sessions/${session.id}/check-ins`)
      .set(member.auth)
      .send({ method: 'qr', token: 'x'.repeat(43) })
      .expect(422);
    expect(bad.body.code).toBe('QR_TOKEN_INVALID');
    t.clock.advance(30_000); // previous window is still accepted
    await t
      .http()
      .post(`/v1/sessions/${session.id}/check-ins`)
      .set(member.auth)
      .send({ method: 'qr', token: qr.body.token })
      .expect(201);
    const svc = t.app.get(QrTokens);
    expect(svc.verify(session.id, qr.body.token, new Date(t.clock.now().getTime() + 60_000))).toBe(
      false,
    );
  });
});

describe('goal board', () => {
  it('assigns increasing versions and returns deltas including deletions', async () => {
    const { owner, member, session } = await sessionFixture(t);
    const a = await addGoal(t, member.auth, session.id, '커서 페이지네이션');
    const b = await addGoal(t, owner.auth, session.id, 'OG 이미지');
    expect([a.version, b.version]).toEqual([1, 2]);

    const toggled = await t
      .http()
      .patch(`/v1/goals/${a.change.goal.id}`)
      .set(member.auth)
      .send({ done: true })
      .expect(200);
    expect(toggled.body.version).toBe(3);
    expect(toggled.body.change.goal.doneAt).not.toBeNull();
    await t.http().delete(`/v1/goals/${b.change.goal.id}`).set(owner.auth).expect(200);

    const delta = await t
      .http()
      .get(`/v1/sessions/${session.id}/goals?sinceVersion=2`)
      .set(member.auth)
      .expect(200);
    expect(delta.body.mode).toBe('delta');
    expect(delta.body.version).toBe(4);
    expect(delta.body.changes.map((c: { type: string }) => c.type)).toEqual(['upsert', 'delete']);

    const snapshot = await t
      .http()
      .get(`/v1/sessions/${session.id}/goals`)
      .set(member.auth)
      .expect(200);
    expect(snapshot.body).toMatchObject({ mode: 'snapshot', version: 4 });
    expect(snapshot.body.goals).toHaveLength(1);
    const ahead = await t
      .http()
      .get(`/v1/sessions/${session.id}/goals?sinceVersion=99`)
      .set(member.auth)
      .expect(200);
    expect(ahead.body.mode).toBe('snapshot');
  });

  it('counts a first completion on the heatmap', async () => {
    const { member, session } = await sessionFixture(t);
    const g = await addGoal(t, member.auth, session.id, 'done once');
    await t
      .http()
      .patch(`/v1/goals/${g.change.goal.id}`)
      .set(member.auth)
      .send({ done: true })
      .expect(200);
    await t
      .http()
      .patch(`/v1/goals/${g.change.goal.id}`)
      .set(member.auth)
      .send({ done: true })
      .expect(200);
    const activity = await t.http().get('/v1/users/member/activity?year=2026').expect(200);
    expect(activity.body).toEqual([{ date: '2026-12-15', count: 1 }]);
  });

  it('only lets members change their own goals, and locks them a day after the session', async () => {
    const { owner, member, outsider, session } = await sessionFixture(t);
    const g = await addGoal(t, member.auth, session.id, 'mine');
    await t
      .http()
      .post(`/v1/sessions/${session.id}/goals`)
      .set(outsider.auth)
      .send({ content: 'x' })
      .expect(403);
    await t
      .http()
      .patch(`/v1/goals/${g.change.goal.id}`)
      .set(owner.auth)
      .send({ done: true })
      .expect(403);
    await t.http().patch(`/v1/goals/missing`).set(owner.auth).send({ done: true }).expect(404);

    t.clock.set('2026-12-16T13:00:01.000Z');
    const locked = await t
      .http()
      .patch(`/v1/goals/${g.change.goal.id}`)
      .set(member.auth)
      .send({ content: 'late' })
      .expect(422);
    expect(locked.body.code).toBe('SESSION_LOCKED');

    t.clock.set('2026-12-23T13:00:01.000Z');
    const old = await t
      .http()
      .get(`/v1/sessions/${session.id}/goals?sinceVersion=0`)
      .set(member.auth)
      .expect(200);
    expect(old.body.mode).toBe('snapshot');
  });

  it('caps goals per user', async () => {
    const { member, session } = await sessionFixture(t);
    for (let i = 0; i < 20; i++) await addGoal(t, member.auth, session.id, `g${i}`);
    await t
      .http()
      .post(`/v1/sessions/${session.id}/goals`)
      .set(member.auth)
      .send({ content: 'one more' })
      .expect(400);
  });

  it('replays the first response for a repeated Idempotency-Key', async () => {
    const { member, session } = await sessionFixture(t);
    const send = () =>
      t
        .http()
        .post(`/v1/sessions/${session.id}/goals`)
        .set(member.auth)
        .set('idempotency-key', 'key-12345678')
        .send({ content: 'once' });
    const first = await send().expect(201);
    const second = await send().expect(201);
    expect(second.headers['idempotent-replay']).toBe('true');
    expect(second.body).toEqual(first.body);
    const board = await t.http().get(`/v1/sessions/${session.id}/goals`).set(member.auth);
    expect(board.body.goals).toHaveLength(1);
    await t
      .http()
      .post(`/v1/sessions/${session.id}/goals`)
      .set(member.auth)
      .set('idempotency-key', 'bad key!')
      .send({ content: 'x' })
      .expect(400);
  });

  it('purges tombstones a week after the session', async () => {
    const { member, session } = await sessionFixture(t);
    const g = await addGoal(t, member.auth, session.id, 'temp');
    await t.http().delete(`/v1/goals/${g.change.goal.id}`).set(member.auth).expect(200);
    const maintenance = t.app.get(SessionMaintenance);
    expect(await maintenance.purgeGoalTombstones()).toBe(0);
    t.clock.set('2026-12-23T00:00:00.000Z');
    expect(await maintenance.purgeGoalTombstones()).toBe(1);
  });
});

import type { AddressInfo } from 'node:net';
import type {
  ClientToServerEvents,
  GoalChangedEvent,
  JoinAck,
  ServerToClientEvents,
} from '@kkiri/realtime';
import { io, type Socket } from 'socket.io-client';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createTestApp, type TestApp } from './app';
import { addGoal, sessionFixture } from './fixtures';

type Client = Socket<ServerToClientEvents, ClientToServerEvents>;

let t: TestApp;
let url: string;
const clients: Client[] = [];

beforeAll(async () => {
  t = await createTestApp();
  await t.app.listen(0);
  url = `http://127.0.0.1:${(t.app.getHttpServer().address() as AddressInfo).port}/rt`;
});
afterAll(() => t.close());
beforeEach(() => t.reset());
afterEach(() => {
  clients.splice(0).forEach((c) => c.disconnect());
});

function connect(token?: string): Promise<Client> {
  const socket: Client = io(url, {
    transports: ['websocket'],
    auth: token ? { token } : {},
    reconnection: false,
    forceNew: true,
  });
  clients.push(socket);
  return new Promise((resolve, reject) => {
    socket.once('connect', () => resolve(socket));
    socket.once('connect_error', reject);
  });
}

const join = (s: Client, sessionId: string, sinceVersion: number | null = null) =>
  new Promise<JoinAck>((resolve) => s.emit('room:join', { sessionId, sinceVersion }, resolve));

const next = <E extends keyof ServerToClientEvents>(s: Client, event: E) =>
  new Promise<Parameters<ServerToClientEvents[E]>[0]>((resolve) =>
    s.once(event, ((p: Parameters<ServerToClientEvents[E]>[0]) => resolve(p)) as never),
  );

describe('socket gateway', () => {
  it('rejects connections without a valid session', async () => {
    await expect(connect()).rejects.toThrow('UNAUTHORIZED');
    await expect(connect('x'.repeat(43))).rejects.toThrow('UNAUTHORIZED');
  });

  it('refuses room joins for non-members and bad payloads', async () => {
    const { outsider, session } = await sessionFixture(t);
    const s = await connect(outsider.token);
    expect(await join(s, session.id)).toEqual({ ok: false, code: 'FORBIDDEN' });
    const bad = await new Promise<JoinAck>((r) =>
      s.emit('room:join', { sessionId: '' } as never, r),
    );
    expect(bad).toEqual({ ok: false, code: 'INVALID' });
  });

  it('broadcasts a REST goal change to other members in order', async () => {
    const { owner, member, session } = await sessionFixture(t);
    const a = await connect(member.token);
    const b = await connect(owner.token);
    const ackA = await join(a, session.id);
    expect(ackA).toMatchObject({ ok: true, mode: 'snapshot', version: 0 });
    await join(b, session.id);

    const received = next(b, 'goal:changed');
    await addGoal(t, member.auth, session.id, '실시간 반영');
    const evt = (await received) as GoalChangedEvent;
    expect(evt).toMatchObject({ sessionId: session.id, version: 1, change: { type: 'upsert' } });
    expect(Date.now() - evt.sentAt).toBeLessThan(1000);
  });

  it('re-joins with sinceVersion and receives only the missed changes', async () => {
    const { owner, member, session } = await sessionFixture(t);
    await addGoal(t, owner.auth, session.id, 'before');
    const s = await connect(member.token);
    const first = await join(s, session.id);
    expect(first).toMatchObject({ mode: 'snapshot', version: 1 });
    s.disconnect();

    await addGoal(t, owner.auth, session.id, 'missed 1');
    await addGoal(t, owner.auth, session.id, 'missed 2');
    const again = await connect(member.token);
    const ack = await join(again, session.id, 1);
    expect(ack).toMatchObject({ ok: true, mode: 'delta', version: 3 });
    if (ack.ok && ack.mode === 'delta') expect(ack.changes).toHaveLength(2);
  });

  it('tracks presence across joins and leaves', async () => {
    const { owner, member, session } = await sessionFixture(t);
    const a = await connect(member.token);
    const ack = await join(a, session.id);
    expect(ack.ok && ack.presence.map((p) => p.username)).toEqual(['member']);

    const b = await connect(owner.token);
    const update = next(a, 'presence:update');
    await join(b, session.id);
    const members = (await update).members.map((m) => m.username).sort();
    expect(members).toEqual(['member', 'owner']);
  });

  it('lets only the owner control the shared timer', async () => {
    const { owner, member, session } = await sessionFixture(t);
    const m = await connect(member.token);
    const o = await connect(owner.token);
    await join(m, session.id);
    await join(o, session.id);

    const denied = await new Promise((r) =>
      m.emit('timer:control', { sessionId: session.id, action: 'start' }, r),
    );
    expect(denied).toEqual({ ok: false, code: 'FORBIDDEN' });

    const state = next(m, 'timer:state');
    const ok = await new Promise((r) =>
      o.emit('timer:control', { sessionId: session.id, action: 'start', durationSec: 1500 }, r),
    );
    expect(ok).toEqual({ ok: true });
    expect((await state).timer).toMatchObject({
      phase: 'focus',
      status: 'running',
      durationSec: 1500,
    });
  });

  it('stores latency samples for the p95 report', async () => {
    const { member } = await sessionFixture(t);
    const s = await connect(member.token);
    s.emit('metrics:latency', { samples: [12, 30, 45] });
    await new Promise((r) => setTimeout(r, 100));
    const keys = await t.redis.keys('latency:*');
    expect(await t.redis.lrange(keys[0]!, 0, -1)).toEqual(['12', '30', '45']);
  });
});

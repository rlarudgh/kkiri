import { createHash } from 'node:crypto';
import { AdminStats, AdminStudy, AdminUser, cursorPage } from '@kkiri/schema';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthSessionStore } from '../src/modules/identity/application/ports/auth-session.store';
import { GithubOAuth } from '../src/modules/identity/application/ports/github-oauth';
import { UserRepository } from '../src/modules/identity/domain/user.repository';
import { StudyCache } from '../src/modules/study/application/ports/study-cache';
import { ENV, type Env } from '../src/shared/config/env';
import { createTestApp, studyInput, type TestApp } from './app';

let t: TestApp;
beforeAll(async () => {
  t = await createTestApp();
});
afterAll(() => t.close());
beforeEach(() => t.reset());

type Auth = { authorization: string };

async function createStudy(auth: Auth, slug: string) {
  const res = await t.http().post('/v1/studies').set(auth).send(studyInput(slug)).expect(201);
  return res.body as { id: string; slug: string };
}

describe('admin authorization', () => {
  it('requires login, an admin role and an admin console session', async () => {
    await t.http().get('/v1/admin/stats').expect(401);

    const user = await t.login('user');
    const res = await t.http().get('/v1/admin/stats').set(user.auth).expect(403);
    expect(res.body.code).toBe('FORBIDDEN');

    // An admin's normal web session is not enough: /admin only takes admin console sessions.
    const admin = await t.loginAdmin('root');
    const web = await t.login('root');
    await t.http().get('/v1/admin/stats').set(web.auth).expect(403);
    await t.http().get('/v1/admin/stats').set(admin.auth).expect(200);
  });

  it('takes effect immediately when the role is revoked', async () => {
    const admin = await t.loginAdmin('root');
    await t.prisma.user.update({ where: { username: 'root' }, data: { role: 'user' } });
    await t.http().get('/v1/admin/stats').set(admin.auth).expect(403);
  });

  it('refuses an admin who has been suspended directly in the database', async () => {
    const admin = await t.loginAdmin('root');
    await t.prisma.user.update({ where: { username: 'root' }, data: { suspendedAt: new Date() } });
    await t.http().get('/v1/admin/stats').set(admin.auth).expect(403);
  });

  it('refuses admin dev-login for non-admins', async () => {
    await t.login('user');
    const res = await t
      .http()
      .post('/v1/auth/dev-login')
      .set('x-kkiri-client', 'server')
      .send({ username: 'user', client: 'admin' })
      .expect(403);
    expect(res.body.code).toBe('FORBIDDEN');
  });

  it('never sets a web cookie for an admin session', async () => {
    await t.loginAdmin('root');
    const res = await t
      .http()
      .post('/v1/auth/dev-login')
      .send({ username: 'root', client: 'admin' })
      .expect(200);
    expect(res.headers['set-cookie']).toBeUndefined();
  });

  it('gives admin sessions a fixed 8 hour lifetime', async () => {
    const { token } = await t.loginAdmin('root');
    const key = `auth:sess:${createHash('sha256').update(token).digest('hex')}`;
    const ttl = await t.redis.ttl(key);
    expect(ttl).toBeGreaterThan(8 * 3600 - 10);
    expect(ttl).toBeLessThanOrEqual(8 * 3600);
  });
});

describe('admin login through GitHub', () => {
  const verifier = 'v'.repeat(43);
  const challenge = createHash('sha256').update(verifier).digest('base64url');

  async function callback(login: string, githubId: number) {
    vi.spyOn(t.app.get(GithubOAuth), 'fetchProfile').mockResolvedValue({
      id: githubId,
      login,
      name: null,
      avatar_url: null,
    });
    const start = await t
      .http()
      .get(`/v1/auth/github?client=admin&code_challenge=${challenge}`)
      .expect(302);
    const state = new URL(start.headers.location as string).searchParams.get('state')!;
    const cb = await t.http().get(`/v1/auth/github/callback?code=x&state=${state}`).expect(302);
    return new URL(cb.headers.location as string);
  }

  it('requires a PKCE challenge', async () => {
    await t.http().get('/v1/auth/github?client=admin').expect(400);
  });

  it('is disabled when ADMIN_ORIGIN is not configured', async () => {
    const env = t.app.get<symbol, Env>(ENV);
    const origin = env.ADMIN_ORIGIN;
    env.ADMIN_ORIGIN = undefined;
    try {
      await t.http().get(`/v1/auth/github?client=admin&code_challenge=${challenge}`).expect(404);
    } finally {
      env.ADMIN_ORIGIN = origin;
    }
  });

  it('sends non-admins back to the console without a session', async () => {
    const back = await callback('stranger', 8);
    expect(back.origin + back.pathname).toBe('http://admin.test/auth/callback');
    expect(back.searchParams.get('error')).toBe('FORBIDDEN');
    expect(back.searchParams.get('code')).toBeNull();
    expect(await t.redis.keys('auth:sess:*')).toEqual([]);
  });

  it('hands admins a one-time code that becomes an admin session', async () => {
    await t.loginAdmin('root');
    await t.prisma.user.update({ where: { username: 'root' }, data: { githubId: 1234n } });
    const back = await callback('root', 1234);
    const code = back.searchParams.get('code')!;
    expect(code).toBeTruthy();
    const ex = await t
      .http()
      .post('/v1/auth/mobile/exchange')
      .send({ code, codeVerifier: verifier })
      .expect(200);
    await t
      .http()
      .get('/v1/admin/stats')
      .set({ authorization: `Bearer ${ex.body.token}` })
      .expect(200);
  });

  it('redirects suspended web users to the login page with the reason', async () => {
    vi.spyOn(t.app.get(GithubOAuth), 'fetchProfile').mockResolvedValue({
      id: 99,
      login: 'banned',
      name: null,
      avatar_url: null,
    });
    await t.login('banned');
    await t.prisma.user.update({
      where: { username: 'banned' },
      data: { suspendedAt: new Date(), githubId: 99n },
    });
    const start = await t.http().get('/v1/auth/github').expect(302);
    const state = new URL(start.headers.location as string).searchParams.get('state')!;
    const cb = await t.http().get(`/v1/auth/github/callback?code=x&state=${state}`).expect(302);
    expect(cb.headers.location).toBe('http://web.test/login?error=ACCOUNT_SUSPENDED');
    expect(cb.headers['set-cookie']).toBeUndefined();
  });
});

describe('admin stats', () => {
  it('counts users, studies by status, sessions and check-ins of the last 7 days', async () => {
    const admin = await t.loginAdmin('root');
    const owner = await t.login('owner');
    await createStudy(owner.auth, 'one');
    const two = await createStudy(owner.auth, 'two');
    await t.prisma.study.update({ where: { id: two.id }, data: { status: 'archived' } });

    const res = await t.http().get('/v1/admin/stats').set(admin.auth).expect(200);
    const stats = AdminStats.parse(res.body);
    expect(stats.users).toEqual({ total: 2, new7d: 2, suspended: 0 });
    expect(stats.studies).toEqual({ recruiting: 1, active: 0, archived: 1 });
    expect(stats.sessions7d).toBe(0);
    expect(stats.checkIns7d).toBe(0);
  });
});

describe('admin studies', () => {
  it('lists every study including archived ones, with search, filter and cursor', async () => {
    const admin = await t.loginAdmin('root');
    const owner = await t.login('owner');
    for (const slug of ['react-a', 'react-b', 'vue-c']) {
      await createStudy(owner.auth, slug);
      t.clock.advance(1000);
    }
    const page = cursorPage(AdminStudy);

    const all = page.parse((await t.http().get('/v1/admin/studies').set(admin.auth)).body);
    expect(all.items.map((s) => s.slug)).toEqual(['vue-c', 'react-b', 'react-a']);
    expect(all.items[0]).toMatchObject({ memberCount: 1, owner: { username: 'owner' } });

    const first = page.parse(
      (await t.http().get('/v1/admin/studies?q=REACT&limit=1').set(admin.auth)).body,
    );
    expect(first.items.map((s) => s.slug)).toEqual(['react-b']);
    const second = page.parse(
      (
        await t
          .http()
          .get(`/v1/admin/studies?q=react&limit=1&cursor=${first.nextCursor}`)
          .set(admin.auth)
      ).body,
    );
    expect(second.items.map((s) => s.slug)).toEqual(['react-a']);
    expect(second.nextCursor).toBeNull();

    await t.http().get('/v1/admin/studies?status=deleted').set(admin.auth).expect(400);
  });

  it('archives a study (hidden from public pages) and restores it', async () => {
    const admin = await t.loginAdmin('root');
    const owner = await t.login('owner');
    const study = await createStudy(owner.auth, 'hide-me');
    const invalidate = vi.spyOn(t.app.get(StudyCache), 'invalidate');

    const res = await t
      .http()
      .patch(`/v1/admin/studies/${study.id}`)
      .set(admin.auth)
      .send({ status: 'archived' })
      .expect(200);
    expect(AdminStudy.parse(res.body).status).toBe('archived');
    await t.http().get('/v1/studies/hide-me').expect(404);
    expect(invalidate).toHaveBeenCalledWith('hide-me');

    // The owner cannot bring it back by themselves, but can still edit other fields.
    const reopen = await t
      .http()
      .patch(`/v1/studies/${study.id}`)
      .set(owner.auth)
      .send({ status: 'recruiting' })
      .expect(403);
    expect(reopen.body.code).toBe('FORBIDDEN');
    await t
      .http()
      .patch(`/v1/studies/${study.id}`)
      .set(owner.auth)
      .send({ title: '새 제목' })
      .expect(200);
    await t.http().get('/v1/studies/hide-me').expect(404);

    await t
      .http()
      .patch(`/v1/admin/studies/${study.id}`)
      .set(admin.auth)
      .send({ status: 'recruiting' })
      .expect(200);
    await t.http().get('/v1/studies/hide-me').expect(200);
    await t
      .http()
      .patch(`/v1/studies/${study.id}`)
      .set(owner.auth)
      .send({ status: 'active' })
      .expect(200);
  });

  it('validates input and reports unknown studies', async () => {
    const admin = await t.loginAdmin('root');
    await t
      .http()
      .patch('/v1/admin/studies/nope')
      .set(admin.auth)
      .send({ status: 'gone' })
      .expect(400);
    await t
      .http()
      .patch('/v1/admin/studies/nope')
      .set(admin.auth)
      .send({ status: 'archived' })
      .expect(404);
  });
});

describe('admin users', () => {
  it('lists users with search and the suspended filter', async () => {
    const admin = await t.loginAdmin('root');
    await t.login('alice');
    const bob = await t.login('bob');
    await t
      .http()
      .patch(`/v1/admin/users/${bob.userId}`)
      .set(admin.auth)
      .send({ suspended: true })
      .expect(200);
    const page = cursorPage(AdminUser);

    const found = page.parse((await t.http().get('/v1/admin/users?q=ALI').set(admin.auth)).body);
    expect(found.items.map((u) => u.username)).toEqual(['alice']);
    const suspended = page.parse(
      (await t.http().get('/v1/admin/users?suspended=true').set(admin.auth)).body,
    );
    expect(suspended.items.map((u) => u.username)).toEqual(['bob']);
    const active = page.parse(
      (await t.http().get('/v1/admin/users?suspended=false').set(admin.auth)).body,
    );
    expect(active.items.map((u) => u.username).sort()).toEqual(['alice', 'root']);
  });

  it('suspends a user: signed out everywhere and unable to log in until unsuspended', async () => {
    const admin = await t.loginAdmin('root');
    const bob = await t.login('bob');
    const bobPhone = await t.login('bob');

    const res = await t
      .http()
      .patch(`/v1/admin/users/${bob.userId}`)
      .set(admin.auth)
      .send({ suspended: true })
      .expect(200);
    expect(AdminUser.parse(res.body).suspendedAt).toBe('2026-12-15T11:00:00.000Z');
    await t.http().get('/v1/me').set(bob.auth).expect(401);
    await t.http().get('/v1/me').set(bobPhone.auth).expect(401);
    const denied = await t
      .http()
      .post('/v1/auth/dev-login')
      .set('x-kkiri-client', 'server')
      .send({ username: 'bob' })
      .expect(403);
    expect(denied.body.code).toBe('ACCOUNT_SUSPENDED');

    await t
      .http()
      .patch(`/v1/admin/users/${bob.userId}`)
      .set(admin.auth)
      .send({ suspended: false })
      .expect(200);
    const again = await t.login('bob');
    await t.http().get('/v1/me').set(again.auth).expect(200);
  });

  it('undoes a session issued while a suspension landed mid-login', async () => {
    await t.login('bob');
    const users = t.app.get(UserRepository);
    const real = await users.findById(
      (await t.prisma.user.findUniqueOrThrow({ where: { username: 'bob' } })).id,
    );
    if (!real) throw new Error('bob missing');
    // The suspension commits after the login check but before the session is re-checked.
    vi.spyOn(users, 'findById').mockResolvedValueOnce({ ...real, suspendedAt: new Date() });
    const destroyAll = vi.spyOn(t.app.get(AuthSessionStore), 'destroyAll');

    const res = await t.http().post('/v1/auth/dev-login').send({ username: 'bob' }).expect(403);
    expect(res.body.code).toBe('ACCOUNT_SUSPENDED');
    expect(destroyAll).toHaveBeenCalledWith(real.id);
  });

  it('cannot suspend admins and validates input', async () => {
    const admin = await t.loginAdmin('root');
    const res = await t
      .http()
      .patch(`/v1/admin/users/${admin.userId}`)
      .set(admin.auth)
      .send({ suspended: true })
      .expect(403);
    expect(res.body.code).toBe('FORBIDDEN');
    await t
      .http()
      .patch(`/v1/admin/users/${admin.userId}`)
      .set(admin.auth)
      .send({ suspended: true, role: 'user' })
      .expect(400);
    await t
      .http()
      .patch('/v1/admin/users/nope')
      .set(admin.auth)
      .send({ suspended: true })
      .expect(404);
  });

  it('includes the role in /me', async () => {
    const admin = await t.loginAdmin('root');
    const me = await t.http().get('/v1/me').set(admin.auth).expect(200);
    expect(me.body.role).toBe('admin');
  });
});

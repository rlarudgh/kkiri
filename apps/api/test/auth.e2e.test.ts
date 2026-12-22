import { createHash } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthService } from '../src/modules/identity/application/auth.service';
import { GithubOAuth } from '../src/modules/identity/application/ports/github-oauth';
import { ENV, type Env } from '../src/shared/config/env';
import { createTestApp, type TestApp } from './app';

let t: TestApp;
beforeAll(async () => {
  t = await createTestApp();
});
afterAll(() => t.close());
beforeEach(() => t.reset());

const cookieOf = (res: { headers: Record<string, unknown> }) =>
  ((res.headers['set-cookie'] as string[] | undefined) ?? []).find((c) =>
    c.startsWith('kkiri_session='),
  )!;

describe('session auth', () => {
  it('rejects anonymous access to protected routes with a problem body', async () => {
    const res = await t.http().get('/v1/me').expect(401);
    expect(res.headers['content-type']).toContain('application/problem+json');
    expect(res.body).toMatchObject({ code: 'UNAUTHORIZED', status: 401 });
  });

  it('accepts a bearer token and an httpOnly cookie', async () => {
    const { auth } = await t.login('alice');
    await t.http().get('/v1/me').set(auth).expect(200);

    const res = await t.http().post('/v1/auth/dev-login').send({ username: 'bob' }).expect(200);
    const cookie = cookieOf(res);
    expect(cookie).toMatch(/HttpOnly/);
    expect(cookie).toMatch(/SameSite=Lax/);
    const me = await t.http().get('/v1/me').set('cookie', cookie.split(';')[0]!).expect(200);
    expect(me.body.username).toBe('bob');
  });

  it('blocks cookie-authenticated writes from other origins (CSRF) but not bearer writes', async () => {
    const res = await t.http().post('/v1/auth/dev-login').send({ username: 'carol' }).expect(200);
    const cookie = cookieOf(res).split(';')[0]!;
    await t
      .http()
      .patch('/v1/me')
      .set('cookie', cookie)
      .set('origin', 'https://evil.test')
      .send({})
      .expect(403);
    await t
      .http()
      .patch('/v1/me')
      .set('cookie', cookie)
      .set('origin', 'http://web.test')
      .send({ displayName: 'C' })
      .expect(200);
    const { auth } = await t.login('dave');
    await t.http().patch('/v1/me').set(auth).send({ displayName: 'D' }).expect(200);
  });

  it('logs out one session or all sessions', async () => {
    const a = await t.login('erin');
    const b = await t.login('erin');
    await t.http().post('/v1/auth/logout').set(a.auth).expect(204);
    await t.http().get('/v1/me').set(a.auth).expect(401);
    await t.http().get('/v1/me').set(b.auth).expect(200);
    const c = await t.login('erin');
    await t.http().post('/v1/auth/logout?all=true').set(c.auth).expect(204);
    await t.http().get('/v1/me').set(b.auth).expect(401);
  });

  it('stores only a hash of the session token in Redis', async () => {
    const { token } = await t.login('frank');
    const hash = createHash('sha256').update(token).digest('hex');
    expect(await t.redis.exists(`auth:sess:${hash}`)).toBe(1);
    expect(await t.redis.keys(`*${token}*`)).toEqual([]);
  });
});

describe('GitHub OAuth', () => {
  it('redirects to GitHub with a one-time state and sanitizes next', async () => {
    const res = await t.http().get('/v1/auth/github?next=//evil.com').expect(302);
    const url = new URL(res.headers.location as string);
    expect(url.host).toBe('github.com');
    const state = url.searchParams.get('state')!;
    const stored = JSON.parse((await t.redis.get(`auth:state:${state}`))!) as { next: string };
    expect(stored.next).toBe('/app');
  });

  it('completes the web callback once, then rejects replay', async () => {
    vi.spyOn(t.app.get(GithubOAuth), 'fetchProfile').mockResolvedValue({
      id: 42,
      login: 'octo',
      name: 'Octo Cat',
      avatar_url: null,
    });
    const start = await t.http().get('/v1/auth/github?next=/app/sessions/1').expect(302);
    const state = new URL(start.headers.location as string).searchParams.get('state')!;

    const cb = await t.http().get(`/v1/auth/github/callback?code=abc&state=${state}`).expect(302);
    expect(cb.headers.location).toBe('http://web.test/app/sessions/1');
    expect(cookieOf(cb)).toBeDefined();
    await t.http().get(`/v1/auth/github/callback?code=abc&state=${state}`).expect(400);
  });

  it('hands mobile a one-time code verified with PKCE', async () => {
    vi.spyOn(t.app.get(GithubOAuth), 'fetchProfile').mockResolvedValue({
      id: 7,
      login: 'mob',
      name: null,
      avatar_url: null,
    });
    const verifier = 'v'.repeat(43);
    const challenge = createHash('sha256').update(verifier).digest('base64url');
    const start = await t
      .http()
      .get(`/v1/auth/github?client=mobile&code_challenge=${challenge}`)
      .expect(302);
    const state = new URL(start.headers.location as string).searchParams.get('state')!;
    const cb = await t.http().get(`/v1/auth/github/callback?code=x&state=${state}`).expect(302);
    const redirect = new URL(cb.headers.location as string);
    expect(redirect.protocol).toBe('kkiri:');
    const code = redirect.searchParams.get('code')!;

    await t
      .http()
      .post('/v1/auth/mobile/exchange')
      .send({ code, codeVerifier: 'w'.repeat(43) })
      .expect(401);

    // The code is single-use even after a failed verifier, so issue a fresh one for the happy path.
    const svc = t.app.get(AuthService);
    const token = await svc.issueSession(
      (await t.prisma.user.findFirstOrThrow({ where: { username: 'mob' } })).id,
      'ios',
    );
    const code2 = await svc.createMobileCode(token, challenge);
    const ok = await t
      .http()
      .post('/v1/auth/mobile/exchange')
      .send({ code: code2, codeVerifier: verifier })
      .expect(200);
    expect(ok.body.token).toBe(token);
    await t
      .http()
      .post('/v1/auth/mobile/exchange')
      .send({ code: code2, codeVerifier: verifier })
      .expect(401);
  });

  describe('web-session (app shell)', () => {
    const webOrigin = () => t.app.get<symbol, Env>(ENV).WEB_ORIGIN;
    const appToken = async (platform: 'ios' | 'android' | 'web' | 'admin' = 'ios') => {
      const { userId } = await t.login('app-user');
      return t.app.get(AuthService).issueSession(userId, platform);
    };
    const webSession = (token: string, next?: string) =>
      t
        .http()
        .post(
          `/v1/auth/web-session${next === undefined ? '' : `?next=${encodeURIComponent(next)}`}`,
        )
        .set('authorization', `Bearer ${token}`);

    it('turns an app bearer session into the web cookie and redirects to the web origin', async () => {
      for (const platform of ['ios', 'android'] as const) {
        const token = await appToken(platform);
        const res = await webSession(token, '/app/studies').expect(302);
        const location = new URL(res.headers.location as string);
        expect(location.origin).toBe(webOrigin());
        expect(location.pathname).toBe('/app/studies');
        const cookie = cookieOf(res);
        expect(cookie).toContain(`kkiri_session=${token}`);
        expect(cookie).toMatch(/HttpOnly/);
        await t.http().get('/v1/me').set('cookie', cookie.split(';')[0]!).expect(200);
      }
    });

    it('falls back to /app for missing or unsafe next values and rejects oversized ones', async () => {
      const token = await appToken();
      for (const next of [undefined, 'https://evil.com', '//evil.com']) {
        const res = await webSession(token, next).expect(302);
        expect(res.headers.location).toBe(`${webOrigin()}/app`);
      }
      await webSession(token, `/${'a'.repeat(500)}`).expect(400);
    });

    it('accepts only a live app session sent as bearer', async () => {
      await t.http().post('/v1/auth/web-session').expect(401);
      await webSession(await appToken('web')).expect(403);
      await webSession(await appToken('admin')).expect(403);

      const res = await t.http().post('/v1/auth/dev-login').send({ username: 'cookie-user' });
      await t
        .http()
        .post('/v1/auth/web-session')
        .set('cookie', cookieOf(res).split(';')[0]!)
        .set('origin', webOrigin())
        .expect(403);

      const token = await appToken();
      await t.http().post('/v1/auth/logout').set('authorization', `Bearer ${token}`).expect(204);
      await webSession(token).expect(401);
    });
  });

  it('requires a PKCE challenge for mobile', async () => {
    await t.http().get('/v1/auth/github?client=mobile').expect(400);
  });
});

describe('platform behaviour', () => {
  it('serves health checks without the version prefix', async () => {
    await t.http().get('/health/live').expect(200);
    await t.http().get('/health/ready').expect(200, { ok: true });
  });

  it('returns validation issues', async () => {
    const { auth } = await t.login('gina');
    const res = await t
      .http()
      .patch('/v1/me')
      .set(auth)
      .send({ timezone: 'Mars/Base' })
      .expect(400);
    expect(res.body.code).toBe('VALIDATION_FAILED');
    expect(res.body.issues[0].path).toEqual(['timezone']);
  });

  it('rate limits auth endpoints per IP', async () => {
    for (let i = 0; i < 20; i++) await t.http().get('/v1/auth/github').expect(302);
    const res = await t.http().get('/v1/auth/github').expect(429);
    expect(res.body.code).toBe('RATE_LIMITED');
    expect(res.headers['retry-after']).toBeDefined();
  });
});

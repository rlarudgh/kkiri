import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { safeNextPath } from '@kkiri/domain';
import { DomainError } from '../../../shared/domain/domain-error';
import { ENV, type Env } from '../../../shared/config/env';
import { assertMayLogIn, type LoginDenial, loginDenial, type User } from '../domain/user';
import { UserRepository } from '../domain/user.repository';
import {
  AuthSessionStore,
  type AuthSession,
  type SessionPlatform,
} from './ports/auth-session.store';
import { GithubOAuth } from './ports/github-oauth';
import { type LoginClient, LoginFlowStore, type OAuthState } from './ports/login-flow.store';

const STATE_TTL_SEC = 10 * 60;
const MOBILE_CODE_TTL_SEC = 60;
const sha256url = (v: string) => createHash('sha256').update(v).digest('base64url');

export type LoginResult =
  | { client: 'web'; token: string; next: string }
  | { client: 'mobile' | 'admin'; oneTimeCode: string }
  /** Refusals the callback turns into a redirect instead of an error page. */
  | { client: LoginClient; denied: LoginDenial };

/** Login, logout and token validation use cases. */
@Injectable()
export class AuthService {
  constructor(
    private readonly users: UserRepository,
    private readonly sessions: AuthSessionStore,
    private readonly flow: LoginFlowStore,
    private readonly github: GithubOAuth,
    @Inject(ENV) private readonly env: Env,
  ) {}

  /** Stores one-time OAuth state (10 min) and returns the GitHub authorize URL. */
  async startGithubLogin(input: {
    next?: string;
    client: LoginClient;
    codeChallenge?: string;
    platform?: 'ios' | 'android';
  }): Promise<string> {
    if (input.client === 'admin' && !this.env.ADMIN_ORIGIN) throw new DomainError('NOT_FOUND');
    if (input.client !== 'web' && !input.codeChallenge) {
      throw new DomainError(
        'VALIDATION_FAILED',
        'code_challenge is required for mobile and admin login',
      );
    }
    const state = randomBytes(24).toString('base64url');
    const value: OAuthState = {
      next: safeNextPath(input.next),
      client: input.client,
      codeChallenge: input.codeChallenge,
      platform: input.platform,
    };
    await this.flow.saveState(state, value, STATE_TTL_SEC);
    return this.github.authorizeUrl(state);
  }

  /** Consumes the state exactly once, signs the GitHub user in and issues a session. */
  async completeGithubLogin(code: string, state: string): Promise<LoginResult> {
    const flow = await this.flow.takeState(state);
    if (!flow)
      throw new DomainError(
        'VALIDATION_FAILED',
        '로그인 요청이 만료되었습니다. 다시 시도해 주세요.',
      );
    const profile = await this.github.fetchProfile(code);
    const user = await this.users.upsertFromGithub({
      githubId: BigInt(profile.id),
      username: profile.login,
      displayName: profile.name,
      avatarUrl: profile.avatar_url,
    });
    const denied = loginDenial(user, flow.client === 'admin');
    if (denied) return { client: flow.client, denied };
    // Mobile and admin both get the token through a PKCE-bound one-time code, never in the URL.
    const platform =
      flow.client === 'web' ? 'web' : flow.client === 'admin' ? 'admin' : (flow.platform ?? 'ios');
    const token = await this.issueCheckedSession(user, platform);
    if (!token) return { client: flow.client, denied: 'ACCOUNT_SUSPENDED' };
    if (flow.client === 'web') return { client: 'web', token, next: flow.next };
    return {
      client: flow.client,
      oneTimeCode: await this.createMobileCode(token, flow.codeChallenge!),
    };
  }

  /** For mobile: hands the session token over via a 60s one-time code instead of the URL. */
  async createMobileCode(token: string, codeChallenge: string): Promise<string> {
    const code = randomBytes(24).toString('base64url');
    await this.flow.saveMobileCode(code, { token, codeChallenge }, MOBILE_CODE_TTL_SEC);
    return code;
  }

  /** Exchanges a one-time code + PKCE verifier for the session token. */
  async exchangeMobileCode(code: string, codeVerifier: string): Promise<string> {
    const stored = await this.flow.takeMobileCode(code);
    if (!stored) throw new DomainError('UNAUTHORIZED', '로그인 코드가 만료되었습니다.');
    const expected = Buffer.from(stored.codeChallenge);
    const actual = Buffer.from(sha256url(codeVerifier));
    if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) {
      throw new DomainError('UNAUTHORIZED', '로그인 검증에 실패했습니다.');
    }
    return stored.token;
  }

  /**
   * Development-only login used by local runs and E2E tests (DEV_LOGIN=true).
   * `asAdmin` issues an admin console session, still only for admins.
   */
  async devLogin(username: string, asAdmin = false): Promise<{ user: User; token: string }> {
    if (!this.env.DEV_LOGIN) throw new DomainError('NOT_FOUND');
    const githubId = BigInt(
      Number.parseInt(createHash('sha1').update(username).digest('hex').slice(0, 12), 16),
    );
    const user = await this.users.ensureByUsername({
      githubId,
      username,
      displayName: username,
      avatarUrl: `https://github.com/identicons/${username}.png`,
    });
    assertMayLogIn(user, asAdmin);
    const token = await this.issueCheckedSession(user, asAdmin ? 'admin' : 'web');
    if (!token) throw new DomainError('ACCOUNT_SUSPENDED', '이용이 정지된 계정입니다.');
    return { user, token };
  }

  /**
   * Issues a session, then re-reads the user: a suspension that landed between the login check
   * and session creation ran `destroyAll` too early to catch this session, so it is undone here.
   */
  private async issueCheckedSession(user: User, platform: SessionPlatform): Promise<string | null> {
    const token = await this.issueSession(user.id, platform);
    const current = await this.users.findById(user.id);
    if (current && !current.suspendedAt) return token;
    await this.sessions.destroyAll(user.id);
    return null;
  }

  issueSession(userId: string, platform: SessionPlatform): Promise<string> {
    return this.sessions.create(userId, platform);
  }

  /**
   * The app shell moves its session into the webview's cookie jar (ADR-0006). Only an app
   * session presented as a bearer token qualifies; the cookie then carries the same token.
   */
  webSession(
    caller: { via: 'cookie' | 'bearer'; platform: SessionPlatform },
    bearer: string | undefined,
    next: string | undefined,
  ): { token: string; location: string } {
    const isApp = caller.platform === 'ios' || caller.platform === 'android';
    if (caller.via !== 'bearer' || !bearer || !isApp) {
      throw new DomainError('FORBIDDEN', '앱 세션만 웹 세션으로 바꿀 수 있습니다.');
    }
    return { token: bearer, location: `${this.env.WEB_ORIGIN}${safeNextPath(next)}` };
  }

  authenticate(token: string): Promise<AuthSession | null> {
    return this.sessions.touch(token);
  }

  async logout(userId: string, sessionHash: string, everywhere: boolean): Promise<void> {
    if (everywhere) await this.sessions.destroyAll(userId);
    else await this.sessions.destroy(sessionHash, userId);
  }
}

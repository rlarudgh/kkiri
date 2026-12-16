import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { safeNextPath } from '@kkiri/domain';
import { DomainError } from '../../../shared/domain/domain-error';
import { ENV, type Env } from '../../../shared/config/env';
import type { User } from '../domain/user';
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
  { client: 'web'; token: string; next: string } | { client: 'mobile'; mobileCode: string };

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
    if (input.client === 'mobile' && !input.codeChallenge) {
      throw new DomainError('VALIDATION_FAILED', 'code_challenge is required for mobile login');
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
    if (flow.client === 'mobile') {
      const token = await this.issueSession(user.id, flow.platform ?? 'ios');
      return {
        client: 'mobile',
        mobileCode: await this.createMobileCode(token, flow.codeChallenge!),
      };
    }
    return { client: 'web', token: await this.issueSession(user.id, 'web'), next: flow.next };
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

  /** Development-only login used by local runs and E2E tests (DEV_LOGIN=true). */
  async devLogin(username: string): Promise<{ user: User; token: string }> {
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
    return { user, token: await this.issueSession(user.id, 'web') };
  }

  issueSession(userId: string, platform: SessionPlatform): Promise<string> {
    return this.sessions.create(userId, platform);
  }

  authenticate(token: string): Promise<AuthSession | null> {
    return this.sessions.touch(token);
  }

  async logout(userId: string, sessionHash: string, everywhere: boolean): Promise<void> {
    if (everywhere) await this.sessions.destroyAll(userId);
    else await this.sessions.destroy(sessionHash, userId);
  }
}

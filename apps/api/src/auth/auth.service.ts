import { Inject, Injectable } from '@nestjs/common';
import { safeNextPath } from '@kkiri/domain';
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { AppError } from '../common/app-error';
import { ENV, type Env } from '../config/env';
import { PrismaService } from '../infra/prisma.service';
import { RedisService } from '../infra/redis';
import type { GithubProfile } from './github.client';
import { SessionStore } from './session.store';

export type LoginClient = 'web' | 'mobile';

interface OAuthState {
  next: string;
  client: LoginClient;
  codeChallenge?: string;
  platform?: 'ios' | 'android';
}

const STATE_TTL_SEC = 10 * 60;
const MOBILE_CODE_TTL_SEC = 60;
const stateKey = (s: string) => `auth:state:${s}`;
const mobileCodeKey = (c: string) => `auth:mcode:${c}`;
const sha256url = (v: string) => createHash('sha256').update(v).digest('base64url');

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly sessions: SessionStore,
    @Inject(ENV) private readonly env: Env,
  ) {}

  /** Stores one-time OAuth state (10 min) and returns its id. */
  async createState(input: {
    next?: string;
    client: LoginClient;
    codeChallenge?: string;
    platform?: 'ios' | 'android';
  }) {
    if (input.client === 'mobile' && !input.codeChallenge) {
      throw new AppError('VALIDATION_FAILED', 'code_challenge is required for mobile login');
    }
    const state = randomBytes(24).toString('base64url');
    const value: OAuthState = {
      next: safeNextPath(input.next),
      client: input.client,
      codeChallenge: input.codeChallenge,
      platform: input.platform,
    };
    await this.redis.set(stateKey(state), JSON.stringify(value), 'EX', STATE_TTL_SEC);
    return state;
  }

  /** Consumes the state exactly once (GETDEL), rejecting replays and expired flows. */
  async consumeState(state: string | undefined): Promise<OAuthState> {
    const raw = state ? await this.redis.getdel(stateKey(state)) : null;
    if (!raw)
      throw new AppError('VALIDATION_FAILED', '로그인 요청이 만료되었습니다. 다시 시도해 주세요.');
    return JSON.parse(raw) as OAuthState;
  }

  /** Creates or refreshes the user from a GitHub profile. */
  async upsertGithubUser(p: GithubProfile) {
    return this.prisma.user.upsert({
      where: { githubId: BigInt(p.id) },
      create: {
        githubId: BigInt(p.id),
        username: p.login,
        displayName: p.name,
        avatarUrl: p.avatar_url,
      },
      update: { username: p.login, displayName: p.name, avatarUrl: p.avatar_url },
    });
  }

  /** For mobile: hand the session token over via a 60s one-time code instead of the URL. */
  async createMobileCode(token: string, codeChallenge: string): Promise<string> {
    const code = randomBytes(24).toString('base64url');
    await this.redis.set(
      mobileCodeKey(code),
      JSON.stringify({ token, codeChallenge }),
      'EX',
      MOBILE_CODE_TTL_SEC,
    );
    return code;
  }

  /** Exchanges a one-time code + PKCE verifier for the session token. */
  async exchangeMobileCode(code: string, codeVerifier: string): Promise<string> {
    const raw = await this.redis.getdel(mobileCodeKey(code));
    if (!raw) throw new AppError('UNAUTHORIZED', '로그인 코드가 만료되었습니다.');
    const { token, codeChallenge } = JSON.parse(raw) as { token: string; codeChallenge: string };
    const expected = Buffer.from(codeChallenge);
    const actual = Buffer.from(sha256url(codeVerifier));
    if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) {
      throw new AppError('UNAUTHORIZED', '로그인 검증에 실패했습니다.');
    }
    return token;
  }

  /** Development-only login used by local runs and E2E tests (DEV_LOGIN=true). */
  async devLogin(username: string) {
    if (!this.env.DEV_LOGIN) throw new AppError('NOT_FOUND');
    const githubId = BigInt(
      Number.parseInt(createHash('sha1').update(username).digest('hex').slice(0, 12), 16),
    );
    return this.prisma.user.upsert({
      where: { username },
      create: {
        githubId,
        username,
        displayName: username,
        avatarUrl: `https://github.com/identicons/${username}.png`,
      },
      update: {},
    });
  }

  issueSession(userId: string, platform: 'web' | 'ios' | 'android') {
    return this.sessions.create(userId, platform);
  }
}

import { Inject, Injectable } from '@nestjs/common';
import { AppError } from '../common/app-error';
import { ENV, type Env } from '../config/env';

export interface GithubProfile {
  id: number;
  login: string;
  name: string | null;
  avatar_url: string | null;
}

/** Minimal GitHub OAuth client. The GitHub access token is used once and never stored. */
@Injectable()
export class GithubClient {
  constructor(@Inject(ENV) private readonly env: Env) {}

  authorizeUrl(state: string): string {
    const url = new URL('https://github.com/login/oauth/authorize');
    url.searchParams.set('client_id', this.env.GITHUB_CLIENT_ID);
    url.searchParams.set('redirect_uri', `${this.env.API_PUBLIC_URL}/v1/auth/github/callback`);
    url.searchParams.set('scope', 'read:user');
    url.searchParams.set('state', state);
    url.searchParams.set('allow_signup', 'true');
    return url.toString();
  }

  async fetchProfile(code: string): Promise<GithubProfile> {
    const tokenRes = await fetch('https://github.com/login/oauth/access_token', {
      method: 'POST',
      headers: { accept: 'application/json', 'content-type': 'application/json' },
      body: JSON.stringify({
        client_id: this.env.GITHUB_CLIENT_ID,
        client_secret: this.env.GITHUB_CLIENT_SECRET,
        code,
      }),
      signal: AbortSignal.timeout(10_000),
    });
    const tokenBody = (await tokenRes.json()) as { access_token?: string };
    if (!tokenBody.access_token) throw new AppError('UNAUTHORIZED', 'GitHub 인증에 실패했습니다.');

    const userRes = await fetch('https://api.github.com/user', {
      headers: {
        authorization: `Bearer ${tokenBody.access_token}`,
        accept: 'application/vnd.github+json',
      },
      signal: AbortSignal.timeout(10_000),
    });
    if (!userRes.ok) throw new AppError('UNAUTHORIZED', 'GitHub 프로필을 가져오지 못했습니다.');
    return (await userRes.json()) as GithubProfile;
  }
}

import { Inject, Injectable } from '@nestjs/common';
import { ENV, type Env } from '../../../shared/config/env';
import { DomainError } from '../../../shared/domain/domain-error';
import { GithubOAuth, type GithubProfile } from '../application/ports/github-oauth';

/** Minimal GitHub OAuth client over fetch. */
@Injectable()
export class GithubClient extends GithubOAuth {
  constructor(@Inject(ENV) private readonly env: Env) {
    super();
  }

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
    if (!tokenBody.access_token)
      throw new DomainError('UNAUTHORIZED', 'GitHub 인증에 실패했습니다.');

    const userRes = await fetch('https://api.github.com/user', {
      headers: {
        authorization: `Bearer ${tokenBody.access_token}`,
        accept: 'application/vnd.github+json',
      },
      signal: AbortSignal.timeout(10_000),
    });
    if (!userRes.ok) throw new DomainError('UNAUTHORIZED', 'GitHub 프로필을 가져오지 못했습니다.');
    return (await userRes.json()) as GithubProfile;
  }
}

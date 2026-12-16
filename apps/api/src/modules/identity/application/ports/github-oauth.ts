export interface GithubProfile {
  id: number;
  login: string;
  name: string | null;
  avatar_url: string | null;
}

/** GitHub OAuth app. The GitHub access token is used once and never stored. */
export abstract class GithubOAuth {
  abstract authorizeUrl(state: string): string;
  abstract fetchProfile(code: string): Promise<GithubProfile>;
}

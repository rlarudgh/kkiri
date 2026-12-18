/** Server-side settings. The admin console exposes no NEXT_PUBLIC_* values. */
export const serverEnv = {
  apiUrl: () => process.env.API_URL ?? 'http://localhost:4000/v1',
  /** Where the browser is sent to start GitHub login. */
  apiPublicUrl: () =>
    process.env.API_PUBLIC_URL ?? process.env.API_URL ?? 'http://localhost:4000/v1',
  devLogin: () => process.env.ADMIN_DEV_LOGIN === 'true',
  secureCookies: () => process.env.NODE_ENV === 'production',
};

/** Admin console session token (httpOnly). Unrelated to the web's kkiri_session cookie. */
export const SESSION_COOKIE = 'kkiri_admin_session';
/** PKCE verifier between /auth/start and /auth/callback. */
export const PKCE_COOKIE = 'kkiri_admin_pkce';
/** Matches the API's admin session TTL (8 hours, never extended). */
export const SESSION_MAX_AGE_SEC = 8 * 60 * 60;

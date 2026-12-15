/** Values the browser may see. Read via literal process.env access so Next inlines them. */
export const publicEnv = {
  apiUrl: process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000/v1',
  socketUrl: process.env.NEXT_PUBLIC_SOCKET_URL ?? 'http://localhost:4000',
  siteUrl: process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000',
  devLogin: process.env.NEXT_PUBLIC_DEV_LOGIN === 'true',
};

/** Server-only API base (may be an internal hostname). */
export const serverApiUrl = () => process.env.API_URL ?? publicEnv.apiUrl;

export const SESSION_COOKIE = 'kkiri_session';

import 'server-only';
import { createApiClient } from '@kkiri/api-client';
import { cookies } from 'next/headers';
import { SESSION_COOKIE, serverApiUrl } from '../config';

/** Session token from the request cookie, if any. Request-time API: call inside <Suspense>. */
export async function sessionToken(): Promise<string | undefined> {
  return (await cookies()).get(SESSION_COOKIE)?.value;
}

/** API client for Server Components acting as the current user (cookie forwarded as Bearer). */
export async function serverApi() {
  const token = await sessionToken();
  return createApiClient({
    baseUrl: serverApiUrl(),
    getAuthHeader: () => (token ? `Bearer ${token}` : undefined),
    init: { cache: 'no-store' },
  });
}

/** Anonymous API client, safe to use inside 'use cache' functions. */
export const publicApi = () => createApiClient({ baseUrl: serverApiUrl() });

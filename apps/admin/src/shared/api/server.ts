import 'server-only';
import { createApiClient, isApiError } from '@kkiri/api-client';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { SESSION_COOKIE, serverEnv } from '../config';

/** API client acting with the admin console session (Bearer, never cached). */
export async function adminApi() {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  return createApiClient({
    baseUrl: serverEnv.apiUrl(),
    getAuthHeader: () => (token ? `Bearer ${token}` : undefined),
    init: { cache: 'no-store' },
  });
}

/** Anonymous client for login (code exchange, dev login). */
export const publicApi = () =>
  createApiClient({ baseUrl: serverEnv.apiUrl(), init: { cache: 'no-store' } });

/**
 * Runs a read for a page. An expired (401) or no longer admin (403) session goes back to
 * the login page; other errors reach the error boundary.
 */
export async function adminRead<T>(fn: (api: Awaited<ReturnType<typeof adminApi>>) => Promise<T>) {
  try {
    return await fn(await adminApi());
  } catch (e) {
    if (isApiError(e) && (e.status === 401 || e.status === 403)) {
      redirect(`/login?error=${e.status === 401 ? 'EXPIRED' : 'FORBIDDEN'}`);
    }
    throw e;
  }
}

export type ActionResult = { ok: true; message: string } | { ok: false; error: string } | null;

/**
 * Runs a change from a Server Action. Server Actions are plain POST endpoints, so the API's
 * admin check on every call is what protects them. An expired session goes to login; other
 * refusals come back as an inline error.
 */
export async function adminWrite(
  fn: (api: Awaited<ReturnType<typeof adminApi>>) => Promise<unknown>,
  message: string,
): Promise<ActionResult> {
  try {
    await fn(await adminApi());
    return { ok: true, message };
  } catch (e) {
    if (isApiError(e) && e.status === 401) redirect('/login?error=EXPIRED');
    const detail = isApiError(e) ? e.problem?.detail : undefined;
    return { ok: false, error: detail ?? '처리하지 못했어요. 잠시 뒤 다시 시도해 주세요.' };
  }
}

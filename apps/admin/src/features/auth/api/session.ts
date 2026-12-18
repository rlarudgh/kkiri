import 'server-only';
import { cookies } from 'next/headers';
import { PKCE_COOKIE, SESSION_COOKIE, SESSION_MAX_AGE_SEC, serverEnv } from '@/shared/config';

const base = () => ({
  httpOnly: true,
  secure: serverEnv.secureCookies(),
  // Lax, not Strict: the session cookie is set at the end of a cross-site redirect chain
  // (GitHub → API → here), and Strict would drop it on the follow-up navigation.
  sameSite: 'lax' as const,
  path: '/',
});

export async function startSession(token: string) {
  const jar = await cookies();
  jar.set(SESSION_COOKIE, token, { ...base(), maxAge: SESSION_MAX_AGE_SEC });
  jar.delete(pkceCookie);
}

export async function endSession() {
  (await cookies()).delete(SESSION_COOKIE);
}

// Deleting needs the same path the cookie was set with; a bare name targets path=/.
const pkceCookie = { name: PKCE_COOKIE, path: '/auth' };

/** Verifier lives 10 minutes, scoped to the callback path. */
export async function savePkceVerifier(verifier: string) {
  (await cookies()).set(PKCE_COOKIE, verifier, { ...base(), path: '/auth', maxAge: 600 });
}

export async function takePkceVerifier() {
  const jar = await cookies();
  const value = jar.get(PKCE_COOKIE)?.value;
  jar.delete(pkceCookie);
  return value;
}

import 'server-only';
import { redirect } from 'next/navigation';
import type { NextRequest } from 'next/server';
import { publicApi } from '@/shared/api';
import { serverEnv } from '@/shared/config';
import { challengeOf, createVerifier } from '@/shared/lib/pkce';
import { savePkceVerifier, startSession, takePkceVerifier } from './session';

const REASONS = new Set(['FORBIDDEN', 'ACCOUNT_SUSPENDED']);

/** GET /auth/start: sends the browser to GitHub through the API. The verifier stays here. */
export async function startLogin() {
  const verifier = createVerifier();
  await savePkceVerifier(verifier);
  const url = new URL(`${serverEnv.apiPublicUrl()}/auth/github`);
  url.searchParams.set('client', 'admin');
  url.searchParams.set('code_challenge', challengeOf(verifier));
  redirect(url.toString());
}

/** GET /auth/callback: the API sends a one-time code, or the reason it refused the login. */
export async function completeLogin(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const refused = params.get('error');
  if (refused) redirect(`/login?error=${REASONS.has(refused) ? refused : 'FAILED'}`);

  const code = params.get('code');
  const verifier = await takePkceVerifier();
  const token =
    code && verifier
      ? await publicApi()
          .auth.exchange(code, verifier)
          .then((r) => r.token)
          .catch(() => null)
      : null;
  if (!token) redirect('/login?error=FAILED');

  await startSession(token);
  redirect('/');
}

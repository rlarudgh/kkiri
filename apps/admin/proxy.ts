import { type NextRequest, NextResponse } from 'next/server';
import { SESSION_COOKIE } from '@/shared/config';
import { loginRedirect } from '@/shared/lib/proxy-rules';

/** Optimistic check only (cookie presence); the API verifies role and session on every call. */
export function proxy(request: NextRequest) {
  const target = loginRedirect(request.nextUrl.pathname, request.cookies.has(SESSION_COOKIE));
  return target ? NextResponse.redirect(new URL(target, request.url)) : NextResponse.next();
}

export const config = {
  matcher: ['/((?!_next/|favicon.ico).*)'],
};

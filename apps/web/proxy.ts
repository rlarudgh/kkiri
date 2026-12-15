import { type NextRequest, NextResponse } from 'next/server';
import { SESSION_COOKIE } from '@/shared/config';
import { AB_COOKIE, loginRedirect, pickVariant } from '@/shared/lib/proxy-rules';

/**
 * Optimistic checks only: cookie presence for /app/** (the API still verifies the session)
 * and landing A/B assignment. No data fetching here.
 */
export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;

  const target = loginRedirect(pathname, search, request.cookies.has(SESSION_COOKIE));
  if (target) return NextResponse.redirect(new URL(target, request.url));

  if (pathname === '/') {
    const existing = request.cookies.get(AB_COOKIE)?.value;
    const variant = pickVariant(existing);
    const res = NextResponse.rewrite(new URL(`/landing/${variant}`, request.url));
    if (existing !== variant) {
      res.cookies.set(AB_COOKIE, variant, {
        maxAge: 60 * 60 * 24 * 30,
        sameSite: 'lax',
        path: '/',
      });
    }
    return res;
  }
  return NextResponse.next();
}

export const config = {
  matcher: ['/', '/app/:path*'],
};

/** Reachable without an admin session: the login page and the OAuth round trip. */
const isPublic = (pathname: string) => pathname === '/login' || pathname.startsWith('/auth/');

/** Login redirect for a path, or null when it may continue. Cookie presence only; the API verifies. */
export function loginRedirect(pathname: string, hasSession: boolean): string | null {
  return hasSession || isPublic(pathname) ? null : '/login';
}

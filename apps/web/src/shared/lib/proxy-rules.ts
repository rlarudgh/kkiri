export const AB_COOKIE = 'kkiri_ab';
export type Variant = 'a' | 'b';

/** Login redirect target for a protected path, or null if the path is public. */
export function loginRedirect(
  pathname: string,
  search: string,
  hasSession: boolean,
): string | null {
  const isProtected = pathname === '/app' || pathname.startsWith('/app/');
  if (!isProtected || hasSession) return null;
  return `/login?next=${encodeURIComponent(pathname + search)}`;
}

/** Keeps an existing valid assignment, otherwise flips a coin. */
export function pickVariant(
  existing: string | undefined,
  random: () => number = Math.random,
): Variant {
  if (existing === 'a' || existing === 'b') return existing;
  return random() < 0.5 ? 'a' : 'b';
}

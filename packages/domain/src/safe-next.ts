const FALLBACK = '/app';

/**
 * Returns a same-origin relative path to redirect to after login, or "/app" if unsafe.
 * Blocks open redirects: absolute URLs, protocol-relative ("//evil.com"),
 * backslash tricks ("/\\evil.com") and control characters, also after URL-decoding.
 */
export function safeNextPath(next: string | null | undefined): string {
  if (!next) return FALLBACK;
  let decoded: string;
  try {
    decoded = decodeURIComponent(next);
  } catch {
    return FALLBACK;
  }
  for (const candidate of [next, decoded]) {
    if (!candidate.startsWith('/')) return FALLBACK;
    if (candidate.startsWith('//') || candidate.startsWith('/\\')) return FALLBACK;
    // eslint-disable-next-line no-control-regex
    if (/[\u0000-\u001f\u007f]/.test(candidate)) return FALLBACK;
  }
  return next;
}

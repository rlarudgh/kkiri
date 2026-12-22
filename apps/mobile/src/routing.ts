export type Origins = {
  /** Web app origin, e.g. "https://kkiri.dev". */
  web: string;
  /** API base including the version prefix, e.g. "https://api.kkiri.dev/v1". */
  api: string;
};

export type Navigation =
  { kind: 'web' } | { kind: 'github-login'; next: string } | { kind: 'external' };

type ParsedUrl = { origin: string; pathname: string; query: Record<string, string> };

const URL_RE = /^([a-z][a-z0-9+.-]*):\/\/([^/?#]+)([^?#]*)(?:\?([^#]*))?/i;

const decode = (s: string) => {
  try {
    return decodeURIComponent(s.replace(/\+/g, ' '));
  } catch {
    return s;
  }
};

/**
 * Minimal absolute-URL parser. React Native's built-in URL lacks reliable `origin` and
 * `searchParams`, so the shell parses the few parts it needs itself.
 */
export function parseUrl(url: string): ParsedUrl | null {
  const m = URL_RE.exec(url);
  if (!m) return null;
  const [, scheme = '', host = '', path = '', search = ''] = m;
  const query: Record<string, string> = {};
  for (const pair of search.split('&')) {
    if (!pair) continue;
    const i = pair.indexOf('=');
    const key = decode(i < 0 ? pair : pair.slice(0, i));
    if (!(key in query)) query[key] = i < 0 ? '' : decode(pair.slice(i + 1));
  }
  return {
    origin: `${scheme.toLowerCase()}://${host.toLowerCase()}`,
    pathname: path || '/',
    query,
  };
}

/**
 * Decides what the shell does with a navigation the webview is about to make:
 * keep kkiri pages in the webview, run GitHub login natively, open everything else outside.
 */
export function classify(url: string, origins: Origins): Navigation {
  if (/^(about|data|blob):/i.test(url)) return { kind: 'web' };
  const target = parseUrl(url);
  const web = parseUrl(origins.web);
  const api = parseUrl(origins.api);
  if (!target || !web || !api) return { kind: 'external' };
  if (target.origin === web.origin) return { kind: 'web' };
  if (target.origin === api.origin) {
    const githubStart = `${api.pathname.replace(/\/$/, '')}/auth/github`;
    if (target.pathname === githubStart && target.query.client !== 'mobile') {
      return { kind: 'github-login', next: target.query.next ?? '/app' };
    }
    return { kind: 'web' };
  }
  return { kind: 'external' };
}

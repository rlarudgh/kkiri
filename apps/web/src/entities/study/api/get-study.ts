import 'server-only';
import { ApiError } from '@kkiri/api-client';
import type { Study, StudySummary } from '@kkiri/schema';
import { cacheLife, cacheTag } from 'next/cache';
import { publicApi } from '@/shared/api/server';
import { serverApiUrl } from '@/shared/config';

export type StudyLookup =
  { kind: 'found'; study: Study } | { kind: 'moved'; slug: string } | { kind: 'missing' };

/**
 * Public study for the detail page, cached until the API reports a change (on-demand revalidation
 * via the `study:{slug}` tag), with a daily fallback refresh.
 */
export async function getStudy(slug: string): Promise<StudyLookup> {
  'use cache';
  cacheLife('days');
  cacheTag(`study:${slug}`);
  const res = await fetch(`${serverApiUrl()}/studies/${encodeURIComponent(slug)}`, {
    redirect: 'manual',
  });
  if (res.status === 301)
    return { kind: 'moved', slug: ((await res.json()) as { slug: string }).slug };
  if (res.status === 404) return { kind: 'missing' };
  if (!res.ok) throw new Error(`Failed to load study ${slug}: ${res.status}`);
  return { kind: 'found', study: (await res.json()) as Study };
}

/** Landing page preview. Falls back to an empty list (cached briefly) if the API is down at build time. */
export async function getFeaturedStudies(): Promise<StudySummary[]> {
  'use cache';
  cacheTag('studies:featured');
  try {
    const items = await publicApi().studies.featured();
    cacheLife('hours');
    return items;
  } catch (e) {
    if (e instanceof ApiError && e.isClientError) throw e;
    cacheLife('seconds');
    return [];
  }
}

/** Slugs for sitemap.xml (up to 1,000 public studies). */
export async function getSitemapStudies(): Promise<{ slug: string; createdAt: string }[]> {
  'use cache';
  cacheTag('studies:sitemap');
  cacheLife('hours');
  const out: { slug: string; createdAt: string }[] = [];
  let cursor: string | undefined;
  try {
    for (let i = 0; i < 20; i++) {
      const page = await publicApi().studies.list({ limit: 50, cursor });
      out.push(...page.items.map((s) => ({ slug: s.slug, createdAt: s.createdAt })));
      if (!page.nextCursor) break;
      cursor = page.nextCursor;
    }
  } catch {
    cacheLife('seconds');
  }
  return out;
}

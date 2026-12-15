import type { MetadataRoute } from 'next';
import { getSitemapStudies } from '@/entities/study/server';
import { publicEnv } from '@/shared/config';

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const studies = await getSitemapStudies();
  return [
    { url: publicEnv.siteUrl, changeFrequency: 'daily', priority: 1 },
    { url: `${publicEnv.siteUrl}/studies`, changeFrequency: 'hourly', priority: 0.9 },
    ...studies.map((s) => ({
      url: `${publicEnv.siteUrl}/studies/${s.slug}`,
      lastModified: s.createdAt,
      priority: 0.7,
    })),
  ];
}

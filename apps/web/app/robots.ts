import type { MetadataRoute } from 'next';
import { publicEnv } from '@/shared/config';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: '*', allow: '/', disallow: ['/app', '/api', '/login'] },
    sitemap: `${publicEnv.siteUrl}/sitemap.xml`,
  };
}

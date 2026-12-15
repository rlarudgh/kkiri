import 'server-only';
import { ApiError } from '@kkiri/api-client';
import type { DailyActivity, PublicProfile } from '@kkiri/schema';
import { cacheLife, cacheTag } from 'next/cache';
import { publicApi } from '@/shared/api/server';

/** Public profile, refreshed hourly (the heatmap changes at most daily). */
export async function getProfile(
  username: string,
): Promise<{ profile: PublicProfile; activity: DailyActivity[]; year: number } | null> {
  'use cache';
  cacheLife('hours');
  cacheTag(`user:${username}`);
  try {
    const api = publicApi();
    const year = new Date().getFullYear();
    const [profile, activity] = await Promise.all([
      api.users.profile(username),
      api.users.activity(username, year),
    ]);
    return { profile, activity, year };
  } catch (e) {
    if (e instanceof ApiError && e.status === 404) return null;
    throw e;
  }
}

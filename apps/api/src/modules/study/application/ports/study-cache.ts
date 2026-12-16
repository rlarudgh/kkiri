/** Tells the web app to drop cached public pages of a study (queued, never inline). */
export abstract class StudyCache {
  abstract invalidate(slug: string, previousSlug?: string | null): Promise<void>;
}

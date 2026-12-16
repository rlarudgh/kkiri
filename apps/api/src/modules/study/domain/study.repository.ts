import type { Study, StudyDraft } from './study';

export abstract class StudyRepository {
  abstract findById(id: string): Promise<Study | null>;
  abstract findBySlug(slug: string): Promise<Study | null>;
  /** Current slug of the non-archived study that used to be reachable at `oldSlug`. */
  abstract findMovedSlug(oldSlug: string): Promise<string | null>;
  /** True if the slug is in use now or was used before (old links must not be taken over). */
  abstract isSlugTaken(slug: string): Promise<boolean>;
  /** Creates the study with `ownerId` as its approved owner. */
  abstract create(draft: StudyDraft, ownerId: string, now: Date): Promise<Study>;
  /** Persists changes and records the previous slug when it changed. */
  abstract save(study: Study): Promise<Study>;
  /** Row lock for the rest of the transaction (capacity checks). */
  abstract lock(id: string): Promise<void>;
}

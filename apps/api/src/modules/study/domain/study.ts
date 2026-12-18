import type { StudyMode, StudyStatus } from '@kkiri/schema';
import { DomainError, notFound } from '../../../shared/domain/domain-error';

export interface StudyProps {
  id: string;
  slug: string;
  title: string;
  description: string;
  tags: string[];
  mode: StudyMode;
  region: string | null;
  capacity: number;
  status: StudyStatus;
  timezone: string;
  /** Set while an admin keeps the study archived. */
  hiddenAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

/** Fields an owner can set when creating a study. */
export type StudyDraft = Pick<
  StudyProps,
  'slug' | 'title' | 'description' | 'tags' | 'mode' | 'region' | 'capacity' | 'timezone'
>;
export type StudyPatch = Partial<StudyDraft & Pick<StudyProps, 'status'>>;

/** Study aggregate: recruiting state, slug history and the offline-needs-region rule. */
export class Study {
  private previous: string | null = null;

  private constructor(private props: StudyProps) {}

  static restore(props: StudyProps): Study {
    return new Study({ ...props, tags: [...props.tags] });
  }

  get id() {
    return this.props.id;
  }
  get slug() {
    return this.props.slug;
  }
  get capacity() {
    return this.props.capacity;
  }
  get timezone() {
    return this.props.timezone;
  }
  get isArchived() {
    return this.props.status === 'archived';
  }
  /** Slug before the last `update`, when it changed; kept so old links keep working. */
  get previousSlug() {
    return this.previous;
  }

  snapshot(): Readonly<StudyProps> {
    return { ...this.props, tags: [...this.props.tags] };
  }

  /** Applications are only accepted while recruiting; archived studies look nonexistent. */
  assertAcceptsApplications(): void {
    if (this.isArchived) throw notFound('Study');
    if (this.props.status !== 'recruiting')
      throw new DomainError('STUDY_NOT_RECRUITING', '모집이 마감된 스터디입니다.');
  }

  /** Whether `patch` would move the study to a new slug. */
  changesSlug(patch: StudyPatch): patch is StudyPatch & { slug: string } {
    return patch.slug !== undefined && patch.slug !== this.props.slug;
  }

  /** Owner edit. A study an admin archived keeps its status until an admin restores it. */
  update(patch: StudyPatch): void {
    if (this.props.hiddenAt && patch.status !== undefined && patch.status !== this.props.status) {
      throw new DomainError('FORBIDDEN', '운영자가 숨긴 스터디라 상태를 바꿀 수 없습니다.');
    }
    const mode = patch.mode ?? this.props.mode;
    const region = patch.region !== undefined ? patch.region : this.props.region;
    if (mode !== 'online' && !region) {
      throw new DomainError('VALIDATION_FAILED', '오프라인·혼합 스터디는 지역이 필요합니다.');
    }
    if (this.changesSlug(patch)) this.previous = this.props.slug;
    const defined = Object.fromEntries(Object.entries(patch).filter(([, v]) => v !== undefined));
    this.props = { ...this.props, ...defined };
  }

  /** Admin status change: archiving puts the study on hold, any other status lifts it. */
  moderate(status: StudyStatus, now: Date): void {
    this.props = {
      ...this.props,
      status,
      hiddenAt: status === 'archived' ? (this.props.hiddenAt ?? now) : null,
    };
  }
}

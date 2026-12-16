import { Inject, Injectable } from '@nestjs/common';
import type {
  ApplyInput,
  CreateStudyInput,
  MemberWithStats,
  Membership as MembershipDto,
  Study as StudyDto,
  StudyListQuery,
  StudySummary,
  UpdateStudyInput,
} from '@kkiri/schema';
import { UnitOfWork } from '../../../shared/application/unit-of-work';
import { CLOCK, type Clock } from '../../../shared/domain/clock';
import { DomainError, notFound } from '../../../shared/domain/domain-error';
import { Membership } from '../domain/membership';
import { MembershipRepository } from '../domain/membership.repository';
import { StudyRepository } from '../domain/study.repository';
import { toMembershipDto } from './membership.mapper';
import { StudyCache } from './ports/study-cache';
import { StudyQueries } from './ports/study.queries';
import { StudyAccess } from './study-access.service';

@Injectable()
export class StudiesService {
  constructor(
    private readonly studies: StudyRepository,
    private readonly memberships: MembershipRepository,
    private readonly queries: StudyQueries,
    private readonly access: StudyAccess,
    private readonly cache: StudyCache,
    private readonly uow: UnitOfWork,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  list(q: StudyListQuery): Promise<{ items: StudySummary[]; nextCursor: string | null }> {
    return this.queries.list(q);
  }

  featured(): Promise<StudySummary[]> {
    return this.queries.featured();
  }

  /** Finds by current slug, or reports the new slug if an old one was used. */
  async getBySlug(slug: string): Promise<{ study: StudyDto } | { movedTo: string }> {
    const study = await this.studies.findBySlug(slug);
    if (study && !study.isArchived) return { study: await this.queries.detail(study.snapshot()) };
    if (!study) {
      const movedTo = await this.studies.findMovedSlug(slug);
      if (movedTo) return { movedTo };
    }
    throw notFound('Study');
  }

  async create(userId: string, input: CreateStudyInput): Promise<StudyDto> {
    await this.assertSlugFree(input.slug);
    const study = await this.studies.create(input, userId, this.clock.now());
    await this.cache.invalidate(study.slug);
    return this.queries.detail(study.snapshot());
  }

  async update(userId: string, studyId: string, input: UpdateStudyInput): Promise<StudyDto> {
    const { study } = await this.access.requireStudy(userId, studyId, 'study:edit');
    if (study.changesSlug(input)) await this.assertSlugFree(input.slug);
    study.update(input);
    const saved = await this.uow.run(() => this.studies.save(study));
    await this.cache.invalidate(saved.slug, study.previousSlug);
    return this.queries.detail(saved.snapshot());
  }

  async apply(userId: string, studyId: string, input: ApplyInput): Promise<MembershipDto> {
    const study = await this.studies.findById(studyId);
    if (!study) throw notFound('Study');
    study.assertAcceptsApplications();
    const existing = await this.memberships.find(userId, studyId);
    Membership.assertCanApply(existing);
    const message = input.message ?? null;
    if (existing) {
      existing.reapply(message);
      return toMembershipDto(await this.memberships.save(existing));
    }
    return toMembershipDto(await this.memberships.createApplication(userId, studyId, message));
  }

  async members(userId: string, studyId: string): Promise<MemberWithStats[]> {
    const { membership } = await this.access.requireStudy(userId, studyId, 'study:view-members');
    return this.queries.members(studyId, membership.role === 'owner', this.clock.now());
  }

  private async assertSlugFree(slug: string): Promise<void> {
    if (await this.studies.isSlugTaken(slug))
      throw new DomainError('SLUG_TAKEN', '이미 사용 중인 주소입니다.');
  }
}

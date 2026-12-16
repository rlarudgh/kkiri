import { Injectable } from '@nestjs/common';
import type { StudyAction } from '@kkiri/domain';
import { DomainError, forbidden, notFound } from '../../../shared/domain/domain-error';
import type { Membership } from '../domain/membership';
import { MembershipRepository } from '../domain/membership.repository';
import type { Study } from '../domain/study';
import { StudyRepository } from '../domain/study.repository';

/**
 * Authorization for everything that happens inside a study. Every context asks here
 * ("may this user do X in study Y?"); the rules themselves live in @kkiri/domain `can()`.
 */
@Injectable()
export class StudyAccess {
  constructor(
    private readonly studies: StudyRepository,
    private readonly memberships: MembershipRepository,
  ) {}

  /** Study-level check: unknown study → 404, no permission → 403. */
  async requireStudy(
    userId: string,
    studyId: string,
    action: StudyAction,
  ): Promise<{ study: Study; membership: Membership }> {
    const study = await this.studies.findById(studyId);
    if (!study) throw notFound('Study');
    const membership = await this.memberships.find(userId, studyId);
    if (!membership || !membership.can(action)) throw forbidden();
    return { study, membership };
  }

  /**
   * Check for something that belongs to a study (a session): non-members get a
   * "members only" 403, members without the permission a plain 403.
   */
  async requireMember(userId: string, studyId: string, action: StudyAction): Promise<Membership> {
    const membership = await this.memberships.find(userId, studyId);
    if (!membership) throw new DomainError('FORBIDDEN', '스터디 멤버만 볼 수 있습니다.');
    if (!membership.can(action)) throw forbidden();
    return membership;
  }
}

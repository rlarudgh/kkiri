import { Inject, Injectable } from '@nestjs/common';
import type {
  DecideMembershipInput,
  Membership as MembershipDto,
  MyMembership,
} from '@kkiri/schema';
import { UnitOfWork } from '../../../shared/application/unit-of-work';
import { CLOCK, type Clock } from '../../../shared/domain/clock';
import { forbidden, notFound } from '../../../shared/domain/domain-error';
import { MembershipRepository } from '../domain/membership.repository';
import { StudyRepository } from '../domain/study.repository';
import { toMembershipDto } from './membership.mapper';
import { StudyCache } from './ports/study-cache';
import { StudyQueries } from './ports/study.queries';
import { StudyAccess } from './study-access.service';

@Injectable()
export class MembershipsService {
  constructor(
    private readonly memberships: MembershipRepository,
    private readonly studies: StudyRepository,
    private readonly queries: StudyQueries,
    private readonly access: StudyAccess,
    private readonly cache: StudyCache,
    private readonly uow: UnitOfWork,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  mine(userId: string): Promise<MyMembership[]> {
    return this.queries.mine(userId);
  }

  /** Owner approves or rejects a pending application; capacity is checked under a study lock. */
  async decide(
    userId: string,
    membershipId: string,
    input: DecideMembershipInput,
  ): Promise<MembershipDto> {
    const target = await this.memberships.findById(membershipId);
    if (!target) throw notFound('Membership');
    const { study } = await this.access.requireStudy(
      userId,
      target.studyId,
      'study:manage-members',
    );
    const now = this.clock.now();
    const updated = await this.uow.run(async () => {
      if (input.status === 'approved') {
        // Lock the study row so two concurrent approvals cannot both pass the capacity check.
        await this.studies.lock(study.id);
        target.approve(now, await this.memberships.countApproved(study.id), study.capacity);
      } else {
        target.reject(now);
      }
      return this.memberships.save(target);
    });
    if (input.status === 'approved') await this.cache.invalidate(study.slug);
    return toMembershipDto(updated);
  }

  /** A member leaves, or the owner removes a member. */
  async remove(userId: string, membershipId: string): Promise<void> {
    const target = await this.memberships.findById(membershipId);
    if (!target) throw notFound('Membership');
    if (target.userId !== userId) {
      const actor = await this.memberships.find(userId, target.studyId);
      if (!actor || !actor.can('study:manage-members')) throw forbidden();
    }
    target.leave(this.clock.now());
    await this.memberships.save(target);
    const study = await this.studies.findById(target.studyId);
    if (study) await this.cache.invalidate(study.slug);
  }
}

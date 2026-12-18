import { Inject, Injectable } from '@nestjs/common';
import type {
  CreateInviteInput,
  Invite as InviteDto,
  InvitePreview,
  MyMembership,
} from '@kkiri/schema';
import { UnitOfWork } from '../../../shared/application/unit-of-work';
import { CLOCK, type Clock } from '../../../shared/domain/clock';
import { notFound } from '../../../shared/domain/domain-error';
import { Invite } from '../domain/invite';
import { InviteRepository } from '../domain/invite.repository';
import { Membership } from '../domain/membership';
import { MembershipRepository } from '../domain/membership.repository';
import type { Study } from '../domain/study';
import { StudyRepository } from '../domain/study.repository';
import { toMembershipDto } from './membership.mapper';
import { StudyCache } from './ports/study-cache';
import { StudyQueries } from './ports/study.queries';
import { StudyAccess } from './study-access.service';

const toInviteDto = (invite: Invite): InviteDto => {
  const p = invite.snapshot();
  return {
    code: p.code,
    studyId: p.studyId,
    expiresAt: p.expiresAt ? p.expiresAt.toISOString() : null,
    createdAt: p.createdAt.toISOString(),
  };
};

/** Invite links: owners create and revoke them; anyone holding one joins without approval. */
@Injectable()
export class InvitesService {
  constructor(
    private readonly invites: InviteRepository,
    private readonly studies: StudyRepository,
    private readonly memberships: MembershipRepository,
    private readonly queries: StudyQueries,
    private readonly access: StudyAccess,
    private readonly cache: StudyCache,
    private readonly uow: UnitOfWork,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async create(userId: string, studyId: string, input: CreateInviteInput): Promise<InviteDto> {
    const { study } = await this.access.requireStudy(userId, studyId, 'study:manage-members');
    if (study.isArchived) throw notFound('Study');
    const now = this.clock.now();
    const invite = await this.invites.create(
      study.id,
      Invite.expiryFrom(now, input.expiresInDays),
      now,
    );
    return toInviteDto(invite);
  }

  async list(userId: string, studyId: string): Promise<InviteDto[]> {
    await this.access.requireStudy(userId, studyId, 'study:manage-members');
    return this.queries.invites(studyId, this.clock.now());
  }

  async revoke(userId: string, code: string): Promise<void> {
    const invite = await this.invites.find(code);
    if (!invite) throw notFound('Invite');
    await this.access.requireStudy(userId, invite.studyId, 'study:manage-members');
    await this.invites.delete(code);
  }

  /** Public: the study behind a usable invite. */
  async preview(code: string): Promise<InvitePreview> {
    const { invite, study } = await this.usable(code);
    return {
      code: invite.code,
      expiresAt: toInviteDto(invite).expiresAt,
      study: await this.queries.detail(study.snapshot()),
    };
  }

  /** Joins the invite's study as an approved member; capacity is checked under a study lock. */
  async accept(userId: string, code: string): Promise<MyMembership> {
    const { study: found } = await this.usable(code);
    const now = this.clock.now();
    const { joined, study } = await this.uow.run(async () => {
      // Same lock as approvals, so invite joins and approvals cannot overfill the study.
      await this.studies.lock(found.id);
      // Re-read under the lock: capacity or status may have changed since the check above.
      const study = await this.studies.findById(found.id);
      if (!study || study.isArchived) throw notFound('Invite');
      const approved = await this.memberships.countApproved(study.id);
      const existing = await this.memberships.find(userId, study.id);
      if (existing) {
        existing.joinByInvite(now, approved, study.capacity);
        return { joined: await this.memberships.save(existing), study };
      }
      Membership.assertHasRoom(approved, study.capacity);
      return { joined: await this.memberships.createMember(userId, study.id, now), study };
    });
    await this.cache.invalidate(study.slug);
    const s = study.snapshot();
    return { ...toMembershipDto(joined), study: { id: s.id, slug: s.slug, title: s.title } };
  }

  /** Unknown codes and archived studies look the same (404); expired links say so (410). */
  private async usable(code: string): Promise<{ invite: Invite; study: Study }> {
    const invite = await this.invites.find(code);
    if (!invite) throw notFound('Invite');
    invite.assertUsable(this.clock.now());
    const study = await this.studies.findById(invite.studyId);
    if (!study || study.isArchived) throw notFound('Invite');
    return { invite, study };
  }
}

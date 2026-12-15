import { Inject, Injectable } from '@nestjs/common';
import { can } from '@kkiri/domain';
import type {
  DecideMembershipInput,
  Membership as MembershipDto,
  MyMembership,
} from '@kkiri/schema';
import { AppError, forbidden, notFound } from '../common/app-error';
import { toMembership } from '../common/serialize';
import { CLOCK, type Clock } from '../infra/clock';
import { PrismaService } from '../infra/prisma.service';
import { StudyCacheService } from '../studies/study-cache.service';
import { AccessService } from './access.service';

@Injectable()
export class MembershipsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: AccessService,
    private readonly cache: StudyCacheService,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async mine(userId: string): Promise<MyMembership[]> {
    const rows = await this.prisma.membership.findMany({
      where: {
        userId,
        status: { in: ['pending', 'approved'] },
        study: { status: { not: 'archived' } },
      },
      include: { study: { select: { id: true, slug: true, title: true } } },
      orderBy: { createdAt: 'desc' },
    });
    return rows.map((m) => ({ ...toMembership(m), study: m.study }));
  }

  /** Owner approves or rejects a pending application; capacity is checked inside the transaction. */
  async decide(
    userId: string,
    membershipId: string,
    input: DecideMembershipInput,
  ): Promise<MembershipDto> {
    const target = await this.prisma.membership.findUnique({
      where: { id: membershipId },
      include: { study: true },
    });
    if (!target) throw notFound('Membership');
    await this.access.requireStudy(userId, target.studyId, 'study:manage-members');
    if (target.status !== 'pending')
      throw new AppError('VALIDATION_FAILED', '대기 중인 신청만 처리할 수 있습니다.');

    const updated = await this.prisma.$transaction(async (tx) => {
      if (input.status === 'approved') {
        // Lock the study row so two concurrent approvals cannot both pass the capacity check.
        await tx.$queryRaw`SELECT id FROM "Study" WHERE id = ${target.studyId} FOR UPDATE`;
        const approved = await tx.membership.count({
          where: { studyId: target.studyId, status: 'approved' },
        });
        if (approved >= target.study.capacity)
          throw new AppError('STUDY_FULL', '정원이 가득 찼습니다.');
      }
      return tx.membership.update({
        where: { id: membershipId },
        data: { status: input.status, decidedAt: this.clock.now() },
      });
    });
    if (input.status === 'approved') await this.cache.invalidateStudy(target.study.slug);
    return toMembership(updated);
  }

  /** A member leaves, or the owner removes a member. Owners cannot leave their own study. */
  async remove(userId: string, membershipId: string): Promise<void> {
    const target = await this.prisma.membership.findUnique({
      where: { id: membershipId },
      include: { study: true },
    });
    if (!target) throw notFound('Membership');
    const self = target.userId === userId;
    if (!self) {
      const actor = await this.access.membership(userId, target.studyId);
      if (!actor || !can(actor, 'study:manage-members')) throw forbidden();
    }
    if (target.role === 'owner')
      throw new AppError('VALIDATION_FAILED', '운영자는 스터디를 떠날 수 없습니다.');
    await this.prisma.membership.update({
      where: { id: membershipId },
      data: { status: 'left', decidedAt: this.clock.now() },
    });
    await this.cache.invalidateStudy(target.study.slug);
  }
}

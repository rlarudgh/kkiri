import { Injectable } from '@nestjs/common';
import type { Membership as MembershipRow } from '../../../generated/prisma/client';
import { DomainError } from '../../../shared/domain/domain-error';
import { isUniqueViolation, PrismaDb } from '../../../shared/infrastructure/prisma-unit-of-work';
import { Membership } from '../domain/membership';
import { MembershipRepository } from '../domain/membership.repository';

const toMembership = (r: MembershipRow) =>
  Membership.restore({
    id: r.id,
    studyId: r.studyId,
    userId: r.userId,
    role: r.role,
    status: r.status,
    appliedMessage: r.appliedMessage,
    createdAt: r.createdAt,
    decidedAt: r.decidedAt,
  });

@Injectable()
export class PrismaMembershipRepository extends MembershipRepository {
  constructor(private readonly db: PrismaDb) {
    super();
  }

  async findById(id: string): Promise<Membership | null> {
    const row = await this.db.client.membership.findUnique({ where: { id } });
    return row ? toMembership(row) : null;
  }

  async find(userId: string, studyId: string): Promise<Membership | null> {
    const row = await this.db.client.membership.findUnique({
      where: { userId_studyId: { userId, studyId } },
    });
    return row ? toMembership(row) : null;
  }

  countApproved(studyId: string): Promise<number> {
    return this.db.client.membership.count({ where: { studyId, status: 'approved' } });
  }

  async createApplication(
    userId: string,
    studyId: string,
    message: string | null,
  ): Promise<Membership> {
    try {
      return toMembership(
        await this.db.client.membership.create({
          data: { userId, studyId, status: 'pending', appliedMessage: message, decidedAt: null },
        }),
      );
    } catch (e) {
      // A concurrent apply or invite join created the row first.
      if (isUniqueViolation(e)) throw new DomainError('ALREADY_APPLIED', '이미 신청했습니다.');
      throw e;
    }
  }

  async createMember(userId: string, studyId: string, now: Date): Promise<Membership> {
    try {
      return toMembership(
        await this.db.client.membership.create({
          data: { userId, studyId, status: 'approved', appliedMessage: null, decidedAt: now },
        }),
      );
    } catch (e) {
      // An application raced in (it does not take the study lock); a retry joins from it.
      if (isUniqueViolation(e))
        throw new DomainError('REQUEST_IN_PROGRESS', '잠시 후 다시 시도해 주세요.');
      throw e;
    }
  }

  async save(m: Membership): Promise<Membership> {
    const p = m.snapshot();
    return toMembership(
      await this.db.client.membership.update({
        where: { id: p.id },
        data: { status: p.status, appliedMessage: p.appliedMessage, decidedAt: p.decidedAt },
      }),
    );
  }
}

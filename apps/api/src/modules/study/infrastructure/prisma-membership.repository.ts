import { Injectable } from '@nestjs/common';
import type { Membership as MembershipRow } from '../../../generated/prisma/client';
import { PrismaDb } from '../../../shared/infrastructure/prisma-unit-of-work';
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
    return toMembership(
      await this.db.client.membership.create({
        data: { userId, studyId, status: 'pending', appliedMessage: message, decidedAt: null },
      }),
    );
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

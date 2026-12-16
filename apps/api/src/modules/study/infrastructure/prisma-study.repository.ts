import { Injectable } from '@nestjs/common';
import type { Study as StudyRow } from '../../../generated/prisma/client';
import { PrismaDb } from '../../../shared/infrastructure/prisma-unit-of-work';
import { Study, type StudyDraft } from '../domain/study';
import { StudyRepository } from '../domain/study.repository';

const toStudy = (r: StudyRow) => Study.restore(r);

@Injectable()
export class PrismaStudyRepository extends StudyRepository {
  constructor(private readonly db: PrismaDb) {
    super();
  }

  async findById(id: string): Promise<Study | null> {
    const row = await this.db.client.study.findUnique({ where: { id } });
    return row ? toStudy(row) : null;
  }

  async findBySlug(slug: string): Promise<Study | null> {
    const row = await this.db.client.study.findUnique({ where: { slug } });
    return row ? toStudy(row) : null;
  }

  async findMovedSlug(oldSlug: string): Promise<string | null> {
    const old = await this.db.client.studySlugHistory.findUnique({
      where: { slug: oldSlug },
      include: { study: { select: { slug: true, status: true } } },
    });
    return old && old.study.status !== 'archived' ? old.study.slug : null;
  }

  async isSlugTaken(slug: string): Promise<boolean> {
    const [taken, history] = await Promise.all([
      this.db.client.study.findUnique({ where: { slug }, select: { id: true } }),
      this.db.client.studySlugHistory.findUnique({ where: { slug } }),
    ]);
    return Boolean(taken || history);
  }

  async create(draft: StudyDraft, ownerId: string, now: Date): Promise<Study> {
    const row = await this.db.client.study.create({
      data: {
        ...draft,
        memberships: {
          create: { userId: ownerId, role: 'owner', status: 'approved', decidedAt: now },
        },
      },
    });
    return toStudy(row);
  }

  async save(study: Study): Promise<Study> {
    const { id, createdAt: _c, updatedAt: _u, ...data } = study.snapshot();
    const previous = study.previousSlug;
    if (previous) {
      await this.db.client.studySlugHistory.upsert({
        where: { slug: previous },
        create: { slug: previous, studyId: id },
        update: { studyId: id },
      });
    }
    return toStudy(await this.db.client.study.update({ where: { id }, data }));
  }

  async lock(id: string): Promise<void> {
    await this.db.client.$queryRaw`SELECT id FROM "Study" WHERE id = ${id} FOR UPDATE`;
  }
}

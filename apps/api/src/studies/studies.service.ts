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
import { AppError, notFound } from '../common/app-error';
import { decodeCursor, toPage } from '../common/cursor';
import { toMembership, toPublicUser, toStudy, toStudySummary } from '../common/serialize';
import { Prisma, type Study } from '../generated/prisma/client';
import { CLOCK, type Clock } from '../infra/clock';
import { PrismaService } from '../infra/prisma.service';
import { AccessService } from '../memberships/access.service';
import { StudyCacheService } from './study-cache.service';

const VISIBLE: Prisma.StudyWhereInput = { status: { in: ['recruiting', 'active'] } };

@Injectable()
export class StudiesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: AccessService,
    private readonly cache: StudyCacheService,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  /** Member count, owner and next session for a set of studies, in 3 queries. */
  private async extras(studies: Study[]) {
    const ids = studies.map((s) => s.id);
    const now = this.clock.now();
    const [counts, owners, next] = await Promise.all([
      this.prisma.membership.groupBy({
        by: ['studyId'],
        where: { studyId: { in: ids }, status: 'approved' },
        _count: { _all: true },
      }),
      this.prisma.membership.findMany({
        where: { studyId: { in: ids }, role: 'owner' },
        select: { studyId: true, user: { select: { username: true, avatarUrl: true } } },
      }),
      this.prisma.studySession.groupBy({
        by: ['studyId'],
        where: { studyId: { in: ids }, startsAt: { gt: now }, canceledAt: null },
        _min: { startsAt: true },
      }),
    ]);
    const countBy = new Map(counts.map((c) => [c.studyId, c._count._all]));
    const ownerBy = new Map(owners.map((o) => [o.studyId, o.user]));
    const nextBy = new Map(next.map((n) => [n.studyId, n._min.startsAt]));
    return (id: string) => ({
      memberCount: countBy.get(id) ?? 0,
      owner: ownerBy.get(id) ?? { username: 'unknown', avatarUrl: null },
      nextSessionAt: nextBy.get(id) ?? null,
    });
  }

  private async toDto(study: Study): Promise<StudyDto> {
    const x = await this.extras([study]);
    return toStudy(study, x(study.id));
  }

  async list(q: StudyListQuery): Promise<{ items: StudySummary[]; nextCursor: string | null }> {
    const cursor = decodeCursor(q.cursor);
    const where: Prisma.StudyWhereInput = {
      AND: [
        VISIBLE,
        q.tag?.length ? { tags: { hasEvery: q.tag } } : {},
        q.region ? { region: q.region } : {},
        q.mode ? { mode: q.mode } : {},
        q.q ? { title: { contains: q.q, mode: 'insensitive' } } : {},
        cursor
          ? {
              OR: [
                { createdAt: { lt: cursor.createdAt } },
                { createdAt: cursor.createdAt, id: { lt: cursor.id } },
              ],
            }
          : {},
      ],
    };
    const rows = await this.prisma.study.findMany({
      where,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: q.limit + 1,
    });
    const x = await this.extras(rows);
    return toPage(rows, q.limit, (s) => toStudySummary(s, x(s.id)));
  }

  async featured(): Promise<StudySummary[]> {
    const rows = await this.prisma.study.findMany({
      where: { status: 'recruiting' },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: 6,
    });
    const x = await this.extras(rows);
    return rows.map((s) => toStudySummary(s, x(s.id)));
  }

  /** Finds by current slug, or reports the new slug if an old one was used. */
  async getBySlug(slug: string): Promise<{ study: StudyDto } | { movedTo: string }> {
    const study = await this.prisma.study.findUnique({ where: { slug } });
    if (study && study.status !== 'archived') return { study: await this.toDto(study) };
    if (!study) {
      const old = await this.prisma.studySlugHistory.findUnique({
        where: { slug },
        include: { study: true },
      });
      if (old && old.study.status !== 'archived') return { movedTo: old.study.slug };
    }
    throw notFound('Study');
  }

  async create(userId: string, input: CreateStudyInput): Promise<StudyDto> {
    await this.assertSlugFree(input.slug);
    const study = await this.prisma.study.create({
      data: {
        ...input,
        memberships: {
          create: { userId, role: 'owner', status: 'approved', decidedAt: this.clock.now() },
        },
      },
    });
    await this.cache.invalidateStudy(study.slug);
    return this.toDto(study);
  }

  async update(userId: string, studyId: string, input: UpdateStudyInput): Promise<StudyDto> {
    const { study: before } = await this.access.requireStudy(userId, studyId, 'study:edit');
    const slugChanged = input.slug !== undefined && input.slug !== before.slug;
    if (slugChanged) await this.assertSlugFree(input.slug!);
    const mode = input.mode ?? before.mode;
    const region = input.region !== undefined ? input.region : before.region;
    if (mode !== 'online' && !region) {
      throw new AppError('VALIDATION_FAILED', '오프라인·혼합 스터디는 지역이 필요합니다.');
    }
    const study = await this.prisma.$transaction(async (tx) => {
      if (slugChanged) {
        await tx.studySlugHistory.upsert({
          where: { slug: before.slug },
          create: { slug: before.slug, studyId },
          update: { studyId },
        });
      }
      return tx.study.update({ where: { id: studyId }, data: input });
    });
    await this.cache.invalidateStudy(study.slug, before.slug);
    return this.toDto(study);
  }

  private async assertSlugFree(slug: string) {
    const [taken, history] = await Promise.all([
      this.prisma.study.findUnique({ where: { slug }, select: { id: true } }),
      this.prisma.studySlugHistory.findUnique({ where: { slug } }),
    ]);
    if (taken || history) throw new AppError('SLUG_TAKEN', '이미 사용 중인 주소입니다.');
  }

  async apply(userId: string, studyId: string, input: ApplyInput): Promise<MembershipDto> {
    const study = await this.prisma.study.findUnique({ where: { id: studyId } });
    if (!study || study.status === 'archived') throw notFound('Study');
    if (study.status !== 'recruiting')
      throw new AppError('STUDY_NOT_RECRUITING', '모집이 마감된 스터디입니다.');

    const existing = await this.access.membership(userId, studyId);
    if (existing?.status === 'approved')
      throw new AppError('ALREADY_MEMBER', '이미 참여 중인 스터디입니다.');
    if (existing?.status === 'pending') throw new AppError('ALREADY_APPLIED', '이미 신청했습니다.');

    const data = {
      status: 'pending' as const,
      appliedMessage: input.message ?? null,
      decidedAt: null,
    };
    const membership = existing
      ? await this.prisma.membership.update({ where: { id: existing.id }, data })
      : await this.prisma.membership.create({ data: { ...data, userId, studyId } });
    return toMembership(membership);
  }

  async members(userId: string, studyId: string): Promise<MemberWithStats[]> {
    const { membership } = await this.access.requireStudy(userId, studyId, 'study:view-members');
    const isOwner = membership.role === 'owner';
    const now = this.clock.now();
    const rows = await this.prisma.membership.findMany({
      where: { studyId, status: isOwner ? { in: ['pending', 'approved'] } : 'approved' },
      include: { user: true },
      orderBy: [{ status: 'asc' }, { createdAt: 'asc' }],
    });
    const [attended, sessions] = await Promise.all([
      this.prisma.checkIn.groupBy({
        by: ['userId'],
        where: { session: { studyId } },
        _count: { _all: true },
      }),
      this.prisma.studySession.findMany({
        where: { studyId, canceledAt: null, startsAt: { lte: now } },
        select: { startsAt: true },
      }),
    ]);
    const attendedBy = new Map(attended.map((a) => [a.userId, a._count._all]));
    return rows.map((m) => {
      const since = m.decidedAt ?? m.createdAt;
      return {
        ...toMembership(m),
        user: toPublicUser(m.user),
        attendance: {
          attended: attendedBy.get(m.userId) ?? 0,
          total: sessions.filter((s) => s.startsAt >= since).length,
        },
      };
    });
  }
}

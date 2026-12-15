import { Injectable } from '@nestjs/common';
import { can, type StudyAction } from '@kkiri/domain';
import { AppError, forbidden, notFound } from '../common/app-error';
import type { Membership, Study, StudySession } from '../generated/prisma/client';
import { PrismaService } from '../infra/prisma.service';

/** Central authorization: answers "may this user do X in this study/session?" via @kkiri/domain. */
@Injectable()
export class AccessService {
  constructor(private readonly prisma: PrismaService) {}

  membership(userId: string, studyId: string): Promise<Membership | null> {
    return this.prisma.membership.findUnique({ where: { userId_studyId: { userId, studyId } } });
  }

  async requireStudy(
    userId: string,
    studyId: string,
    action: StudyAction,
  ): Promise<{ study: Study; membership: Membership }> {
    const study = await this.prisma.study.findUnique({ where: { id: studyId } });
    if (!study) throw notFound('Study');
    const membership = await this.membership(userId, studyId);
    if (!membership || !can(membership, action)) throw forbidden();
    return { study, membership };
  }

  async requireSession(
    userId: string,
    sessionId: string,
    action: StudyAction,
  ): Promise<{ session: StudySession & { study: Study }; membership: Membership }> {
    const session = await this.prisma.studySession.findUnique({
      where: { id: sessionId },
      include: { study: true },
    });
    if (!session) throw notFound('Session');
    const membership = await this.membership(userId, session.studyId);
    if (!membership || !can(membership, action)) {
      throw membership ? forbidden() : new AppError('FORBIDDEN', '스터디 멤버만 볼 수 있습니다.');
    }
    return { session, membership };
  }
}

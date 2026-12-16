import { Injectable } from '@nestjs/common';
import type { StudyAction } from '@kkiri/domain';
import { notFound } from '../../../shared/domain/domain-error';
import { type Membership, StudyAccess } from '../../study';
import { StudySessionRepository } from '../domain/repositories';
import type { StudySession } from '../domain/study-session';

/** "May this user do X in this session?" — the session's study decides (study context). */
@Injectable()
export class SessionAccess {
  constructor(
    private readonly sessions: StudySessionRepository,
    private readonly studies: StudyAccess,
  ) {}

  async requireSession(
    userId: string,
    sessionId: string,
    action: StudyAction,
  ): Promise<{ session: StudySession; membership: Membership }> {
    const session = await this.sessions.findById(sessionId);
    if (!session) throw notFound('Session');
    const membership = await this.studies.requireMember(userId, session.studyId, action);
    return { session, membership };
  }
}

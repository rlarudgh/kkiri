import { Inject, Injectable } from '@nestjs/common';
import { canEditGoals, GOAL_EDIT_GRACE_MS } from '@kkiri/domain';
import type {
  CreateGoalInput,
  GoalChange,
  GoalMutationResult,
  GoalSync,
  UpdateGoalInput,
} from '@kkiri/schema';
import { AppError, notFound } from '../common/app-error';
import { toGoal } from '../common/serialize';
import type { Goal, Prisma, StudySession } from '../generated/prisma/client';
import { CLOCK, type Clock } from '../infra/clock';
import { PrismaService } from '../infra/prisma.service';
import { AccessService } from '../memberships/access.service';
import { ActivityService } from './activity.service';
import { RealtimePublisher } from './realtime/realtime.publisher';

/** Above this many changes a snapshot is cheaper than a delta. */
export const MAX_DELTA = 500;
/** Tombstones are purged this long after a session ends; older sinceVersion gets a snapshot. */
export const TOMBSTONE_RETENTION_MS = 7 * 24 * 60 * 60 * 1000;
export const MAX_GOALS_PER_USER = 20;

const toChange = (g: Goal): GoalChange =>
  g.deletedAt
    ? { type: 'delete', goalId: g.id, userId: g.userId, version: g.version }
    : { type: 'upsert', goal: toGoal(g) };

@Injectable()
export class GoalsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: AccessService,
    private readonly activity: ActivityService,
    private readonly publisher: RealtimePublisher,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  /**
   * Changes since `since` (delta) or the full board (snapshot).
   * The version is read before the goals so a concurrent write can only make the delta
   * include more than the reported version, never less.
   */
  async syncSince(sessionId: string, since: number | null | undefined): Promise<GoalSync> {
    const session = await this.prisma.studySession.findUnique({
      where: { id: sessionId },
      select: { goalVersion: true, endsAt: true },
    });
    if (!session) throw notFound('Session');
    const version = session.goalVersion;
    const tombstonesPurged =
      this.clock.now().getTime() > session.endsAt.getTime() + TOMBSTONE_RETENTION_MS;

    if (since !== null && since !== undefined && since <= version && !tombstonesPurged) {
      const rows = await this.prisma.goal.findMany({
        where: { sessionId, version: { gt: since } },
        orderBy: { version: 'asc' },
        take: MAX_DELTA + 1,
      });
      if (rows.length <= MAX_DELTA) return { mode: 'delta', changes: rows.map(toChange), version };
    }
    const goals = await this.prisma.goal.findMany({
      where: { sessionId, deletedAt: null },
      orderBy: [{ userId: 'asc' }, { position: 'asc' }],
    });
    return { mode: 'snapshot', goals: goals.map(toGoal), version };
  }

  /** Bumps the session's goal version and runs `write` in the same transaction, then broadcasts. */
  private async mutate(
    sessionId: string,
    write: (tx: Prisma.TransactionClient, version: number) => Promise<Goal>,
  ): Promise<GoalMutationResult> {
    const goal = await this.prisma.$transaction(async (tx) => {
      const [row] = await tx.$queryRaw<{ goalVersion: number }[]>`
        UPDATE "StudySession" SET "goalVersion" = "goalVersion" + 1
        WHERE id = ${sessionId} RETURNING "goalVersion"`;
      return write(tx, row!.goalVersion);
    });
    const change = toChange(goal);
    this.publisher.goalChanged(sessionId, goal.version, change);
    return { change, version: goal.version };
  }

  private assertEditable(session: StudySession) {
    if (!canEditGoals(session, this.clock.now())) {
      throw new AppError(
        'SESSION_LOCKED',
        `세션이 끝나고 ${GOAL_EDIT_GRACE_MS / 3_600_000}시간이 지나 목표를 바꿀 수 없습니다.`,
      );
    }
  }

  async create(
    userId: string,
    sessionId: string,
    input: CreateGoalInput,
  ): Promise<GoalMutationResult> {
    const { session } = await this.access.requireSession(userId, sessionId, 'session:write-goals');
    this.assertEditable(session);
    const mine = await this.prisma.goal.aggregate({
      where: { sessionId, userId, deletedAt: null },
      _count: { _all: true },
      _max: { position: true },
    });
    if (mine._count._all >= MAX_GOALS_PER_USER) {
      throw new AppError(
        'VALIDATION_FAILED',
        `목표는 세션당 ${MAX_GOALS_PER_USER}개까지 등록할 수 있습니다.`,
      );
    }
    const position = (mine._max.position ?? -1) + 1;
    return this.mutate(sessionId, (tx, version) =>
      tx.goal.create({ data: { sessionId, userId, content: input.content, position, version } }),
    );
  }

  private async ownGoal(userId: string, goalId: string) {
    const goal = await this.prisma.goal.findUnique({ where: { id: goalId } });
    if (!goal || goal.deletedAt) throw notFound('Goal');
    if (goal.userId !== userId) throw new AppError('FORBIDDEN', '본인 목표만 바꿀 수 있습니다.');
    const { session } = await this.access.requireSession(
      userId,
      goal.sessionId,
      'session:write-goals',
    );
    this.assertEditable(session);
    return { goal, session };
  }

  async update(
    userId: string,
    goalId: string,
    input: UpdateGoalInput,
  ): Promise<GoalMutationResult> {
    const { goal, session } = await this.ownGoal(userId, goalId);
    const now = this.clock.now();
    const completing = input.done === true && goal.doneAt === null;
    const user = completing
      ? await this.prisma.user.findUniqueOrThrow({ where: { id: userId } })
      : null;
    return this.mutate(session.id, async (tx, version) => {
      if (user) await this.activity.bump(tx, userId, now, user.timezone);
      return tx.goal.update({
        where: { id: goalId },
        data: {
          version,
          content: input.content,
          position: input.position,
          doneAt: input.done === undefined ? undefined : input.done ? (goal.doneAt ?? now) : null,
        },
      });
    });
  }

  async remove(userId: string, goalId: string): Promise<GoalMutationResult> {
    const { session } = await this.ownGoal(userId, goalId);
    return this.mutate(session.id, (tx, version) =>
      tx.goal.update({ where: { id: goalId }, data: { version, deletedAt: this.clock.now() } }),
    );
  }

  /** Daily cleanup: hard-delete tombstones of sessions that ended over a week ago. */
  async purgeTombstones(): Promise<number> {
    const cutoff = new Date(this.clock.now().getTime() - TOMBSTONE_RETENTION_MS);
    const { count } = await this.prisma.goal.deleteMany({
      where: { deletedAt: { not: null }, session: { endsAt: { lt: cutoff } } },
    });
    return count;
  }
}

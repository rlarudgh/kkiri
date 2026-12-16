import { Inject, Injectable } from '@nestjs/common';
import type { CreateGoalInput, GoalMutationResult, GoalSync, UpdateGoalInput } from '@kkiri/schema';
import { UnitOfWork } from '../../../shared/application/unit-of-work';
import { CLOCK, type Clock } from '../../../shared/domain/clock';
import { notFound } from '../../../shared/domain/domain-error';
import { Goal, MAX_DELTA } from '../domain/goal';
import { GoalRepository, StudySessionRepository } from '../domain/repositories';
import { TOMBSTONE_RETENTION_MS } from '../domain/study-session';
import { ActivityService } from './activity.service';
import { toGoalChange, toGoalDto } from './mappers';
import { RealtimeEvents } from './ports/realtime-events';
import { SessionQueries } from './ports/session.queries';
import { SessionAccess } from './session-access.service';

@Injectable()
export class GoalsService {
  constructor(
    private readonly sessions: StudySessionRepository,
    private readonly goals: GoalRepository,
    private readonly access: SessionAccess,
    private readonly activity: ActivityService,
    private readonly queries: SessionQueries,
    private readonly events: RealtimeEvents,
    private readonly uow: UnitOfWork,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async sync(
    userId: string,
    sessionId: string,
    since: number | null | undefined,
  ): Promise<GoalSync> {
    await this.access.requireSession(userId, sessionId, 'session:join');
    return this.syncSince(sessionId, since);
  }

  /**
   * Changes since `since` (delta) or the full board (snapshot), for an already authorized caller.
   * The version is read before the goals so a concurrent write can only make the delta include
   * more than the reported version, never less.
   */
  async syncSince(sessionId: string, since: number | null | undefined): Promise<GoalSync> {
    const session = await this.sessions.findById(sessionId);
    if (!session) throw notFound('Session');
    const version = session.goalVersion;
    if (
      since !== null &&
      since !== undefined &&
      since <= version &&
      !session.tombstonesMayBeGone(this.clock.now())
    ) {
      const changed = await this.goals.changedSince(sessionId, since, MAX_DELTA + 1);
      if (changed.length <= MAX_DELTA)
        return { mode: 'delta', changes: changed.map(toGoalChange), version };
    }
    const live = await this.goals.live(sessionId);
    return { mode: 'snapshot', goals: live.map(toGoalDto), version };
  }

  async create(
    userId: string,
    sessionId: string,
    input: CreateGoalInput,
  ): Promise<GoalMutationResult> {
    const { session } = await this.access.requireSession(userId, sessionId, 'session:write-goals');
    session.assertGoalsEditable(this.clock.now());
    const { count, maxPosition } = await this.goals.tally(sessionId, userId);
    Goal.assertRoomForAnother(count);
    const goal = await this.uow.run(async () =>
      this.goals.create({
        sessionId,
        userId,
        content: input.content,
        position: (maxPosition ?? -1) + 1,
        version: await this.sessions.nextGoalVersion(sessionId),
      }),
    );
    return this.publish(goal);
  }

  async update(
    userId: string,
    goalId: string,
    input: UpdateGoalInput,
  ): Promise<GoalMutationResult> {
    const goal = await this.ownGoal(userId, goalId);
    const now = this.clock.now();
    const timezone = goal.completes(input) ? await this.queries.timezoneOf(userId) : null;
    const saved = await this.uow.run(async () => {
      if (timezone) await this.activity.recordGoalDone(userId, now, timezone);
      goal.edit(input, await this.sessions.nextGoalVersion(goal.sessionId), now);
      return this.goals.save(goal);
    });
    return this.publish(saved);
  }

  async remove(userId: string, goalId: string): Promise<GoalMutationResult> {
    const goal = await this.ownGoal(userId, goalId);
    const saved = await this.uow.run(async () => {
      goal.remove(await this.sessions.nextGoalVersion(goal.sessionId), this.clock.now());
      return this.goals.save(goal);
    });
    return this.publish(saved);
  }

  /** Hard-deletes tombstones that delta sync no longer needs. */
  purgeTombstones(): Promise<number> {
    return this.goals.purgeTombstones(
      new Date(this.clock.now().getTime() - TOMBSTONE_RETENTION_MS),
    );
  }

  private async ownGoal(userId: string, goalId: string): Promise<Goal> {
    const goal = await this.goals.findById(goalId);
    if (!goal || goal.isDeleted) throw notFound('Goal');
    goal.assertOwnedBy(userId);
    const { session } = await this.access.requireSession(
      userId,
      goal.sessionId,
      'session:write-goals',
    );
    session.assertGoalsEditable(this.clock.now());
    return goal;
  }

  private publish(goal: Goal): GoalMutationResult {
    const change = toGoalChange(goal);
    const { version } = goal.snapshot();
    this.events.goalChanged(goal.sessionId, version, change);
    return { change, version };
  }
}

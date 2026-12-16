import { Inject, Injectable } from '@nestjs/common';
import type { GoalSync, PresenceMember, TimerControlInput, TimerState } from '@kkiri/schema';
import { CLOCK, type Clock } from '../../../shared/domain/clock';
import { nextTimerState } from '../domain/timer';
import { GoalsService } from './goals.service';
import { type Focus, LatencyRecorder, PresenceStore, TimerStore } from './ports/room-state';
import { SessionQueries } from './ports/session.queries';
import { SessionAccess } from './session-access.service';

export type JoinResult =
  | { ok: false; code: 'FORBIDDEN' }
  | ({ ok: true; presence: PresenceMember[]; timer: TimerState | null; isNew: boolean } & GoalSync);

/** Realtime room use cases: joining with delta sync, presence, the shared timer, metrics. */
@Injectable()
export class SessionRoomService {
  constructor(
    private readonly access: SessionAccess,
    private readonly goals: GoalsService,
    private readonly presence: PresenceStore,
    private readonly timers: TimerStore,
    private readonly latency: LatencyRecorder,
    private readonly queries: SessionQueries,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  private async isMember(userId: string, sessionId: string): Promise<boolean> {
    return this.access
      .requireSession(userId, sessionId, 'session:join')
      .then(() => true)
      .catch(() => false);
  }

  async join(userId: string, sessionId: string, sinceVersion: number | null): Promise<JoinResult> {
    if (!(await this.isMember(userId, sessionId))) return { ok: false, code: 'FORBIDDEN' };
    const isNew = await this.presence.beat(sessionId, userId, 'focused');
    const [sync, presence, timer] = await Promise.all([
      this.goals.syncSince(sessionId, sinceVersion),
      this.presenceList(sessionId),
      this.timers.get(sessionId),
    ]);
    return { ok: true, ...sync, presence, timer, isNew };
  }

  heartbeat(sessionId: string, userId: string, focus: Focus): Promise<boolean> {
    return this.presence.beat(sessionId, userId, focus);
  }

  leave(sessionId: string, userId: string): Promise<void> {
    return this.presence.leave(sessionId, userId);
  }

  async presenceList(sessionId: string): Promise<PresenceMember[]> {
    const present = await this.presence.members(sessionId);
    if (present.length === 0) return [];
    const focusBy = new Map(present.map((p) => [p.userId, p.focus]));
    const users = await this.queries.users([...focusBy.keys()]);
    return users.map((u) => ({ ...u, focus: focusBy.get(u.id) === 'idle' ? 'idle' : 'focused' }));
  }

  claimPresenceBroadcast(sessionId: string, ms: number): Promise<boolean> {
    return this.presence.claimBroadcast(sessionId, ms);
  }

  /** Owner-only timer control; returns null state when reset, 'FORBIDDEN' for others. */
  async controlTimer(
    userId: string,
    input: TimerControlInput,
    now = Date.now(),
  ): Promise<{ ok: true; timer: TimerState | null } | { ok: false; code: 'FORBIDDEN' }> {
    const allowed = await this.access
      .requireSession(userId, input.sessionId, 'session:control-timer')
      .then(() => true)
      .catch(() => false);
    if (!allowed) return { ok: false, code: 'FORBIDDEN' };
    const prev = await this.timers.get(input.sessionId);
    const timer = nextTimerState(prev, input, userId, now);
    await this.timers.set(input.sessionId, timer);
    return { ok: true, timer };
  }

  async recordLatency(samples: number[]): Promise<void> {
    if (samples.length === 0) return;
    await this.latency.record(this.clock.now().toISOString().slice(0, 13), samples);
  }
}

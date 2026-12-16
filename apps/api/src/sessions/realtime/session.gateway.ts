import { Inject } from '@nestjs/common';
import {
  ConnectedSocket,
  MessageBody,
  type OnGatewayConnection,
  type OnGatewayDisconnect,
  type OnGatewayInit,
  SubscribeMessage,
  WebSocketGateway,
} from '@nestjs/websockets';
import { can } from '@kkiri/domain';
import { TimerControlInput } from '@kkiri/schema';
import {
  type ClientToServerEvents,
  type InterServerEvents,
  type JoinAck,
  NAMESPACE,
  roomOf,
  type ServerToClientEvents,
  type SocketData,
  userRoomOf,
} from '@kkiri/realtime';
import type { Logger } from 'pino';
import type { Namespace, Socket } from 'socket.io';
import { z } from 'zod';
import { SESSION_COOKIE } from '../../auth/auth-user';
import { readBearer } from '../../auth/auth.guard';
import { SessionStore } from '../../auth/session.store';
import { LOGGER } from '../../infra/logger';
import { RedisService } from '../../infra/redis';
import { AccessService } from '../../memberships/access.service';
import { GoalsService } from '../goals.service';
import { PresenceService } from './presence.service';
import { RealtimePublisher } from './realtime.publisher';
import { TimerService } from './timer.service';

type TypedSocket = Socket<
  ClientToServerEvents,
  ServerToClientEvents,
  InterServerEvents,
  SocketData
>;
type TypedNamespace = Namespace<
  ClientToServerEvents,
  ServerToClientEvents,
  InterServerEvents,
  SocketData
>;

const JoinPayload = z.object({
  sessionId: z.string().min(1).max(64),
  sinceVersion: z.number().int().min(0).nullable(),
});
const SessionPayload = z.object({ sessionId: z.string().min(1).max(64) });
const HeartbeatPayload = SessionPayload.extend({ focus: z.enum(['focused', 'idle']) });
const LatencyPayload = z.object({
  samples: z.array(z.number().finite().min(-5_000).max(60_000)).max(100),
});

const PRESENCE_DEBOUNCE_MS = 2_000;
const LATENCY_KEY_TTL_SEC = 7 * 24 * 60 * 60;

export function parseCookies(header: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  for (const part of header?.split(';') ?? []) {
    const i = part.indexOf('=');
    if (i < 0) continue;
    const k = part.slice(0, i).trim();
    try {
      out[k] = decodeURIComponent(part.slice(i + 1).trim());
    } catch {
      out[k] = part.slice(i + 1).trim();
    }
  }
  return out;
}

/**
 * Socket.IO gateway for session rooms (docs/06-realtime.md).
 * Writes go through REST; this gateway handles joins (with delta sync), presence and the timer.
 */
@WebSocketGateway({ namespace: NAMESPACE })
export class SessionGateway implements OnGatewayInit, OnGatewayConnection, OnGatewayDisconnect {
  private nsp!: TypedNamespace;

  constructor(
    private readonly sessions: SessionStore,
    private readonly access: AccessService,
    private readonly goals: GoalsService,
    private readonly presence: PresenceService,
    private readonly timer: TimerService,
    private readonly publisher: RealtimePublisher,
    private readonly redis: RedisService,
    @Inject(LOGGER) private readonly logger: Logger,
  ) {}

  afterInit(nsp: TypedNamespace): void {
    this.nsp = nsp;
    this.publisher.attach(nsp as unknown as Parameters<RealtimePublisher['attach']>[0]);
    // Authenticate during the handshake so unauthenticated clients never get a connected socket.
    nsp.use((socket, next) => {
      const token =
        (typeof socket.handshake.auth?.token === 'string'
          ? socket.handshake.auth.token
          : undefined) ??
        readBearer(socket.handshake.headers.authorization) ??
        parseCookies(socket.handshake.headers.cookie)[SESSION_COOKIE];
      if (!token) return next(new Error('UNAUTHORIZED'));
      this.sessions.touch(token).then(
        (session) => {
          if (!session) return next(new Error('UNAUTHORIZED'));
          socket.data.userId = session.userId;
          socket.data.joinedSessions = new Set();
          next();
        },
        (err: unknown) => next(err instanceof Error ? err : new Error('UNAUTHORIZED')),
      );
    });
  }

  async handleConnection(socket: TypedSocket): Promise<void> {
    await socket.join(userRoomOf(socket.data.userId));
  }

  async handleDisconnect(socket: TypedSocket): Promise<void> {
    for (const sessionId of socket.data.joinedSessions ?? []) {
      await this.leaveIfLastSocket(socket, sessionId);
    }
  }

  @SubscribeMessage('room:join')
  async join(
    @ConnectedSocket() socket: TypedSocket,
    @MessageBody() body: unknown,
  ): Promise<JoinAck> {
    const parsed = JoinPayload.safeParse(body);
    if (!parsed.success) return { ok: false, code: 'INVALID' };
    const { sessionId, sinceVersion } = parsed.data;

    const session = await this.access
      .requireSession(socket.data.userId, sessionId, 'session:join')
      .catch(() => null);
    if (!session) return { ok: false, code: 'FORBIDDEN' };

    await socket.join(roomOf(sessionId));
    socket.data.joinedSessions.add(sessionId);
    const isNew = await this.presence.beat(sessionId, socket.data.userId, 'focused');
    const [sync, members, timer] = await Promise.all([
      this.goals.syncSince(sessionId, sinceVersion),
      this.presence.list(sessionId),
      this.timer.get(sessionId),
    ]);
    if (isNew) this.broadcastPresence(sessionId, true);
    return { ok: true, ...sync, serverNow: Date.now(), presence: members, timer };
  }

  @SubscribeMessage('room:leave')
  async leave(@ConnectedSocket() socket: TypedSocket, @MessageBody() body: unknown): Promise<void> {
    const parsed = SessionPayload.safeParse(body);
    if (!parsed.success) return;
    await socket.leave(roomOf(parsed.data.sessionId));
    await this.leaveIfLastSocket(socket, parsed.data.sessionId);
    socket.data.joinedSessions.delete(parsed.data.sessionId);
  }

  @SubscribeMessage('presence:heartbeat')
  async heartbeat(
    @ConnectedSocket() socket: TypedSocket,
    @MessageBody() body: unknown,
  ): Promise<void> {
    const parsed = HeartbeatPayload.safeParse(body);
    if (!parsed.success || !socket.data.joinedSessions.has(parsed.data.sessionId)) return;
    const isNew = await this.presence.beat(
      parsed.data.sessionId,
      socket.data.userId,
      parsed.data.focus,
    );
    this.broadcastPresence(parsed.data.sessionId, isNew);
  }

  @SubscribeMessage('timer:control')
  async controlTimer(@ConnectedSocket() socket: TypedSocket, @MessageBody() body: unknown) {
    const parsed = TimerControlInput.safeParse(body);
    if (!parsed.success) return { ok: false, code: 'INVALID' };
    const { sessionId } = parsed.data;
    const { membership } = await this.access
      .requireSession(socket.data.userId, sessionId, 'session:join')
      .catch(() => ({ membership: null }));
    if (!membership || !can(membership, 'session:control-timer'))
      return { ok: false, code: 'FORBIDDEN' };
    const timer = await this.timer.control(parsed.data, socket.data.userId);
    this.nsp.to(roomOf(sessionId)).emit('timer:state', { sessionId, timer });
    return { ok: true };
  }

  /** Delivery latency samples from clients; aggregated per hour for the p95 report. */
  @SubscribeMessage('metrics:latency')
  async latency(@MessageBody() body: unknown): Promise<void> {
    const parsed = LatencyPayload.safeParse(body);
    if (!parsed.success || parsed.data.samples.length === 0) return;
    const hour = new Date().toISOString().slice(0, 13);
    const key = `latency:${hour}`;
    await this.redis
      .multi()
      .rpush(key, ...parsed.data.samples.map(String))
      .expire(key, LATENCY_KEY_TTL_SEC)
      .exec();
  }

  /** Removes presence only when none of this user's sockets remain in the room (web + app). */
  private async leaveIfLastSocket(socket: TypedSocket, sessionId: string): Promise<void> {
    const remaining = await this.nsp.in(roomOf(sessionId)).fetchSockets();
    if (remaining.some((s) => s.id !== socket.id && s.data.userId === socket.data.userId)) return;
    await this.presence.leave(sessionId, socket.data.userId);
    this.broadcastPresence(sessionId, true);
  }

  /** Sends the member list at most once per 2s per session, and only when it may have changed. */
  private broadcastPresence(sessionId: string, changed: boolean): void {
    if (!changed) return;
    void (async () => {
      const ok = await this.redis.set(
        `presence:debounce:${sessionId}`,
        '1',
        'PX',
        PRESENCE_DEBOUNCE_MS,
        'NX',
      );
      if (!ok) {
        // A broadcast is already scheduled within the window; make sure the final state still goes out.
        setTimeout(() => void this.emitPresence(sessionId), PRESENCE_DEBOUNCE_MS).unref();
        return;
      }
      await this.emitPresence(sessionId);
    })().catch((err: unknown) => this.logger.warn({ err, sessionId }, 'presence broadcast failed'));
  }

  private async emitPresence(sessionId: string): Promise<void> {
    const members = await this.presence.list(sessionId);
    this.nsp.to(roomOf(sessionId)).emit('presence:update', { sessionId, members });
  }
}

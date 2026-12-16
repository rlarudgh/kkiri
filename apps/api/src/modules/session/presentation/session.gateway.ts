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
import type { Namespace, Socket } from 'socket.io';
import { z } from 'zod';
import { LOGGER, type Logger } from '../../../shared/application/logger';
import { AuthService, parseCookies, readBearer, SESSION_COOKIE } from '../../identity';
import { SessionRoomService } from '../application/session-room.service';
import { SocketIoRealtimeEvents } from './socket-io.realtime-events';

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

/**
 * Socket.IO transport for session rooms (docs/06-realtime.md). Writes go through REST; this
 * gateway authenticates the handshake, validates payloads and delegates to SessionRoomService.
 */
@WebSocketGateway({ namespace: NAMESPACE })
export class SessionGateway implements OnGatewayInit, OnGatewayConnection, OnGatewayDisconnect {
  private nsp!: TypedNamespace;

  constructor(
    private readonly auth: AuthService,
    private readonly rooms: SessionRoomService,
    private readonly events: SocketIoRealtimeEvents,
    @Inject(LOGGER) private readonly logger: Logger,
  ) {}

  afterInit(nsp: TypedNamespace): void {
    this.nsp = nsp;
    this.events.attach(nsp as unknown as Parameters<SocketIoRealtimeEvents['attach']>[0]);
    // Authenticate during the handshake so unauthenticated clients never get a connected socket.
    nsp.use((socket, next) => {
      const token =
        (typeof socket.handshake.auth?.token === 'string'
          ? socket.handshake.auth.token
          : undefined) ??
        readBearer(socket.handshake.headers.authorization) ??
        parseCookies(socket.handshake.headers.cookie)[SESSION_COOKIE];
      if (!token) return next(new Error('UNAUTHORIZED'));
      this.auth.authenticate(token).then(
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
    const result = await this.rooms.join(socket.data.userId, sessionId, sinceVersion);
    if (!result.ok) return result;
    await socket.join(roomOf(sessionId));
    socket.data.joinedSessions.add(sessionId);
    const { isNew, ...ack } = result;
    if (isNew) this.broadcastPresence(sessionId, true);
    return { ...ack, serverNow: Date.now() };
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
    const isNew = await this.rooms.heartbeat(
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
    const result = await this.rooms.controlTimer(socket.data.userId, parsed.data);
    if (!result.ok) return result;
    const { sessionId } = parsed.data;
    this.nsp.to(roomOf(sessionId)).emit('timer:state', { sessionId, timer: result.timer });
    return { ok: true };
  }

  /** Delivery latency samples from clients, for the p95 report. */
  @SubscribeMessage('metrics:latency')
  async latency(@MessageBody() body: unknown): Promise<void> {
    const parsed = LatencyPayload.safeParse(body);
    if (parsed.success) await this.rooms.recordLatency(parsed.data.samples);
  }

  /** Removes presence only when none of this user's sockets remain in the room (web + app). */
  private async leaveIfLastSocket(socket: TypedSocket, sessionId: string): Promise<void> {
    const remaining = await this.nsp.in(roomOf(sessionId)).fetchSockets();
    if (remaining.some((s) => s.id !== socket.id && s.data.userId === socket.data.userId)) return;
    await this.rooms.leave(sessionId, socket.data.userId);
    this.broadcastPresence(sessionId, true);
  }

  /** Sends the member list at most once per 2s per session, and only when it may have changed. */
  private broadcastPresence(sessionId: string, changed: boolean): void {
    if (!changed) return;
    void (async () => {
      if (!(await this.rooms.claimPresenceBroadcast(sessionId, PRESENCE_DEBOUNCE_MS))) {
        // A broadcast is already scheduled within the window; make sure the final state still goes out.
        setTimeout(() => void this.emitPresence(sessionId), PRESENCE_DEBOUNCE_MS).unref();
        return;
      }
      await this.emitPresence(sessionId);
    })().catch((err: unknown) => this.logger.warn({ err, sessionId }, 'presence broadcast failed'));
  }

  private async emitPresence(sessionId: string): Promise<void> {
    const members = await this.rooms.presenceList(sessionId);
    this.nsp.to(roomOf(sessionId)).emit('presence:update', { sessionId, members });
  }
}

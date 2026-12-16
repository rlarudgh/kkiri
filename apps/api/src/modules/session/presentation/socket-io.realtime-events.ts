import { Injectable } from '@nestjs/common';
import type { CheckIn, GoalChange, StudySession } from '@kkiri/schema';
import { roomOf, type ServerToClientEvents } from '@kkiri/realtime';
import type { Namespace } from 'socket.io';
import { RealtimeEvents } from '../application/ports/realtime-events';

/**
 * Emits room events after DB commits. The gateway hands over its namespace on init;
 * in processes without a socket server (worker, some tests) emits are no-ops.
 */
@Injectable()
export class SocketIoRealtimeEvents extends RealtimeEvents {
  private nsp: Namespace<Record<string, never>, ServerToClientEvents> | null = null;

  attach(nsp: Namespace<Record<string, never>, ServerToClientEvents>): void {
    this.nsp = nsp;
  }

  goalChanged(sessionId: string, version: number, change: GoalChange): void {
    this.nsp
      ?.to(roomOf(sessionId))
      .emit('goal:changed', { sessionId, version, change, sentAt: Date.now() });
  }

  checkInCreated(sessionId: string, checkIn: CheckIn): void {
    this.nsp?.to(roomOf(sessionId)).emit('checkin:created', { sessionId, checkIn });
  }

  sessionUpdated(session: StudySession): void {
    this.nsp?.to(roomOf(session.id)).emit('session:updated', {
      sessionId: session.id,
      startsAt: session.startsAt,
      endsAt: session.endsAt,
      canceled: session.canceledAt !== null,
    });
  }
}

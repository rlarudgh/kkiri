'use client';

import { boardFromSnapshot, queryKeys, type ApiClient } from '@kkiri/api-client';
import { bindSessionRealtime, type KkiriSocket } from '@kkiri/api-client/react';
import { HEARTBEAT_INTERVAL_MS } from '@kkiri/realtime';
import type { CheckIn, PresenceMember, SessionRoom, TimerState } from '@kkiri/schema';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';

export type ConnectionState = 'connecting' | 'connected' | 'reconnecting';

const LATENCY_SAMPLE_RATE = 0.1;
const LATENCY_FLUSH_MS = 30_000;

/**
 * Wires one session room to the socket: goal board sync (delta on reconnect), presence heartbeats,
 * shared timer, live check-ins and latency sampling. Cleans up on unmount or when the route is hidden.
 */
export function useSessionRealtime(api: ApiClient, socket: KkiriSocket, room: SessionRoom) {
  const qc = useQueryClient();
  const sessionId = room.session.id;
  const [presence, setPresence] = useState<PresenceMember[]>([]);
  const [timer, setTimer] = useState<TimerState | null>(null);
  const [checkIns, setCheckIns] = useState<CheckIn[]>(room.checkIns);
  const [connection, setConnection] = useState<ConnectionState>(
    socket.connected ? 'connected' : 'connecting',
  );
  const [clockOffsetMs, setClockOffsetMs] = useState(0);

  // Seed the board before children render; a cached board from an earlier visit is kept so the
  // join below can ask only for the delta since its version.
  useState(() => {
    const key = queryKeys.goalBoard(sessionId);
    if (!qc.getQueryData(key)) qc.setQueryData(key, boardFromSnapshot(room.goals, room.version));
    return null;
  });

  useEffect(() => {
    const samples: number[] = [];
    const unbind = bindSessionRealtime(socket, qc, api, sessionId, {
      onJoin: (ack) => {
        setPresence(ack.presence);
        setTimer(ack.timer);
        setClockOffsetMs(ack.serverNow - Date.now());
      },
      onLatency: (ms) => {
        if (Math.random() < LATENCY_SAMPLE_RATE) samples.push(Math.round(ms));
      },
    });
    const onPresence = (p: { sessionId: string; members: PresenceMember[] }) =>
      p.sessionId === sessionId && setPresence(p.members);
    const onTimer = (p: { sessionId: string; timer: TimerState | null }) =>
      p.sessionId === sessionId && setTimer(p.timer);
    const onCheckIn = (p: { sessionId: string; checkIn: CheckIn }) =>
      p.sessionId === sessionId &&
      setCheckIns((list) =>
        list.some((c) => c.user.id === p.checkIn.user.id) ? list : [...list, p.checkIn],
      );
    const onSessionUpdated = (p: { sessionId: string }) =>
      p.sessionId === sessionId &&
      void qc.invalidateQueries({ queryKey: queryKeys.sessionRoom(sessionId) });
    const onConnect = () => setConnection('connected');
    const onDisconnect = () => setConnection('reconnecting');

    socket.on('presence:update', onPresence);
    socket.on('timer:state', onTimer);
    socket.on('checkin:created', onCheckIn);
    socket.on('session:updated', onSessionUpdated);
    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    if (!socket.connected) socket.connect();

    const focus = () => (document.visibilityState === 'visible' ? 'focused' : 'idle');
    const beat = () =>
      socket.connected && socket.emit('presence:heartbeat', { sessionId, focus: focus() });
    const heartbeat = setInterval(beat, HEARTBEAT_INTERVAL_MS);
    document.addEventListener('visibilitychange', beat);
    const flush = setInterval(() => {
      if (samples.length && socket.connected)
        socket.emit('metrics:latency', { samples: samples.splice(0, 100) });
    }, LATENCY_FLUSH_MS);

    return () => {
      unbind();
      clearInterval(heartbeat);
      clearInterval(flush);
      document.removeEventListener('visibilitychange', beat);
      socket.off('presence:update', onPresence);
      socket.off('timer:state', onTimer);
      socket.off('checkin:created', onCheckIn);
      socket.off('session:updated', onSessionUpdated);
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
    };
  }, [api, qc, socket, sessionId]);

  return { presence, timer, checkIns, setCheckIns, connection, clockOffsetMs };
}

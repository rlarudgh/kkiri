'use client';

import type { KkiriSocket } from '@kkiri/api-client/react';
import { NAMESPACE } from '@kkiri/realtime';
import { io } from 'socket.io-client';
import { publicEnv } from '../config';

let socket: KkiriSocket | null = null;

/** One socket per tab, authenticated by the session cookie; created lazily on the session room. */
export function getSocket(): KkiriSocket {
  if (!socket) {
    socket = io(`${publicEnv.socketUrl}${NAMESPACE}`, {
      transports: ['websocket'],
      withCredentials: true,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 10_000,
    });
  }
  return socket;
}

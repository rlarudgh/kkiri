'use client';

import type { KkiriSocket } from '@kkiri/api-client/react';
import type { TimerState } from '@kkiri/schema';
import { Button } from '@/shared/ui';

type Action = 'start' | 'pause' | 'resume' | 'reset';

export function TimerControls({
  socket,
  sessionId,
  timer,
}: {
  socket: KkiriSocket;
  sessionId: string;
  timer: TimerState | null;
}) {
  const send = (action: Action, phase?: 'focus' | 'break') =>
    socket.emit('timer:control', { sessionId, action, phase }, () => undefined);
  return (
    <div className="flex flex-wrap gap-1.5">
      {!timer || timer.status === 'paused' ? (
        timer ? (
          <Button size="sm" onClick={() => send('resume')}>
            재개
          </Button>
        ) : (
          <>
            <Button size="sm" onClick={() => send('start', 'focus')}>
              집중 25분
            </Button>
            <Button size="sm" variant="secondary" onClick={() => send('start', 'break')}>
              휴식 5분
            </Button>
          </>
        )
      ) : (
        <Button size="sm" variant="secondary" onClick={() => send('pause')}>
          일시정지
        </Button>
      )}
      {timer ? (
        <Button size="sm" variant="ghost" onClick={() => send('reset')}>
          초기화
        </Button>
      ) : null}
    </div>
  );
}

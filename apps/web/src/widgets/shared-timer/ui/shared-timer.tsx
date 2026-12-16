'use client';

import type { KkiriSocket } from '@kkiri/api-client/react';
import type { TimerState } from '@kkiri/schema';
import { useEffect, useState } from 'react';
import { TimerControls } from '@/features/control-timer';
import { formatClock } from '@/shared/lib';
import { Card } from '@/shared/ui';

function remaining(t: TimerState, serverNow: number) {
  if (t.status === 'paused' || t.startedAt === null) return t.remainingSec;
  return Math.max(0, t.durationSec - (serverNow - t.startedAt) / 1000);
}

/** Countdown computed locally from the shared state + server clock offset; no per-second traffic. */
export function SharedTimer(props: {
  socket: KkiriSocket;
  sessionId: string;
  timer: TimerState | null;
  clockOffsetMs: number;
  canControl: boolean;
}) {
  const { timer, clockOffsetMs } = props;
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (timer?.status !== 'running') return;
    const id = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(id);
  }, [timer?.status]);

  const left = timer ? remaining(timer, now + clockOffsetMs) : null;
  return (
    <Card className="flex flex-wrap items-center gap-4 py-5">
      <div>
        <p className="text-xs font-medium text-muted">
          {timer ? (timer.phase === 'focus' ? '집중' : '휴식') : '공유 타이머'}
        </p>
        <p
          className={`font-mono text-[32px] font-semibold leading-none tabular-nums ${timer?.status === 'running' ? 'text-brand-600' : 'text-ink'}`}
          aria-live="off"
        >
          {left === null ? '--:--' : formatClock(left)}
        </p>
      </div>
      {props.canControl ? (
        <div className="ml-auto">
          <TimerControls socket={props.socket} sessionId={props.sessionId} timer={timer} />
        </div>
      ) : null}
    </Card>
  );
}

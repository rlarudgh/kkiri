'use client';

import { canEditGoals } from '@kkiri/domain';
import type { Me, SessionRoom as Room } from '@kkiri/schema';
import Link from 'next/link';
import { useMemo } from 'react';
import { SessionStatusBadge } from '@/entities/session';
import { UserChip } from '@/entities/user';
import { CheckInButton } from '@/features/check-in';
import { api } from '@/shared/api';
import { formatRange } from '@/shared/lib';
import { getSocket } from '@/shared/lib/socket';
import { Card } from '@/shared/ui';
import { PresenceBar } from '@/widgets/presence-bar';
import { SessionBoard } from '@/widgets/session-board';
import { SharedTimer } from '@/widgets/shared-timer';
import { useSessionRealtime } from './use-session-realtime';

export function SessionRoomClient({ room, me }: { room: Room; me: Me }) {
  const socket = useMemo(getSocket, []);
  const rt = useSessionRealtime(api, socket, room);
  const { session, study } = room;
  const editable = canEditGoals(
    {
      startsAt: new Date(session.startsAt),
      endsAt: new Date(session.endsAt),
      canceledAt: session.canceledAt ? new Date(session.canceledAt) : null,
    },
    new Date(),
  );
  const checkedIn = rt.checkIns.some((c) => c.user.id === me.id);

  return (
    <div className="space-y-6">
      {rt.connection === 'reconnecting' ? (
        <div
          role="status"
          className="rounded-lg border border-amber-100 bg-amber-50 px-4 py-2.5 text-sm text-amber-800"
        >
          연결이 끊겨 다시 연결하는 중이에요. 그동안의 변경은 다시 연결되면 채워집니다.
        </div>
      ) : null}
      <header className="flex flex-wrap items-start gap-4 border-b border-line pb-6">
        <div className="flex-1 space-y-2">
          <Link
            href={`/studies/${study.slug}`}
            className="text-sm font-medium text-muted hover:text-ink"
          >
            {study.title}
          </Link>
          <h1 className="text-[26px] font-bold tracking-tight">
            {formatRange(session.startsAt, session.endsAt, study.timezone)}
          </h1>
          <div className="flex items-center gap-3">
            <SessionStatusBadge session={session} />
            <PresenceBar members={rt.presence} />
          </div>
        </div>
        <CheckInButton
          session={session}
          checkedIn={checkedIn}
          onCheckedIn={(r) =>
            rt.setCheckIns((list) =>
              list.some((c) => c.user.id === me.id) ? list : [...list, r.checkIn],
            )
          }
        />
      </header>
      <SharedTimer
        socket={socket}
        sessionId={session.id}
        timer={rt.timer}
        clockOffsetMs={rt.clockOffsetMs}
        canControl={room.myRole === 'owner'}
      />
      <SessionBoard sessionId={session.id} me={me} members={room.members} editable={editable} />
      <Card className="space-y-2">
        <h2 className="text-sm font-semibold">
          체크인 {rt.checkIns.length}/{room.members.length}
        </h2>
        <div className="flex flex-wrap gap-3">
          {rt.checkIns.map((c) => (
            <UserChip key={c.user.id} user={c.user} size={22} />
          ))}
        </div>
      </Card>
    </div>
  );
}

import { ApiError } from '@kkiri/api-client';
import { notFound, redirect } from 'next/navigation';
import { Suspense } from 'react';
import { serverApi } from '@/shared/api/server';
import { Skeleton } from '@/shared/ui';
import { SessionRoomClient } from './session-room';

async function Room({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const api = await serverApi();
  try {
    const [room, me] = await Promise.all([api.sessions.room(id), api.me.get()]);
    return <SessionRoomClient room={room} me={me} />;
  } catch (e) {
    if (e instanceof ApiError && e.status === 404) notFound();
    if (e instanceof ApiError && e.status === 403) redirect('/app?denied=1');
    throw e;
  }
}

export function SessionRoomPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<Skeleton className="h-96" />}>
      <Room params={params} />
    </Suspense>
  );
}

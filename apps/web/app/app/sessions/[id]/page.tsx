import { SessionRoomPage } from '@/views/session-room';

export default function Page({ params }: PageProps<'/app/sessions/[id]'>) {
  return <SessionRoomPage params={params} />;
}

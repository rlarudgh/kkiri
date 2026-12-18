import { InvitePage, inviteMetadata } from '@/views/invite';

export const metadata = inviteMetadata;

export default function Page({ params }: PageProps<'/i/[code]'>) {
  return <InvitePage params={params} />;
}

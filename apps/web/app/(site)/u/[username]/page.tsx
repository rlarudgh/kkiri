import { ProfilePage } from '@/views/profile';

export default function Page({ params }: PageProps<'/u/[username]'>) {
  return <ProfilePage params={params} />;
}

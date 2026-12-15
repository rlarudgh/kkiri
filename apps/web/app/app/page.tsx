import { DashboardPage } from '@/views/dashboard';

export default function Page({ searchParams }: PageProps<'/app'>) {
  return <DashboardPage searchParams={searchParams as Promise<{ denied?: string }>} />;
}

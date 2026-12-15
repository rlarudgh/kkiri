import type { Metadata } from 'next';
import { LoginPage } from '@/views/login';

export const metadata: Metadata = { title: '로그인 · kkiri', robots: { index: false } };

export default function Page() {
  return <LoginPage />;
}

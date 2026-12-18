import type { Metadata } from 'next';
import { MyStudiesPage } from '@/views/my-studies';

export const metadata: Metadata = { title: '내 스터디 · kkiri' };

export default function Page() {
  return <MyStudiesPage />;
}

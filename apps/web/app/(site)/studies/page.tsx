import type { Metadata } from 'next';
import { StudyExplorePage } from '@/views/study-explore';

export const metadata: Metadata = {
  title: '스터디 찾기 · kkiri',
  alternates: { canonical: '/studies' },
};

export default function Page({ searchParams }: PageProps<'/studies'>) {
  return <StudyExplorePage searchParams={searchParams} />;
}

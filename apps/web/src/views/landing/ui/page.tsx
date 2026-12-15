import Link from 'next/link';
import { StudyCard } from '@/entities/study';
import { getFeaturedStudies } from '@/entities/study/server';
import { buttonClass, EmptyState } from '@/shared/ui';

const COPY = {
  a: {
    title: '같이 앉아서, 각자 코딩하기',
    body: '오늘의 목표를 올리고 서로의 진행을 실시간으로 보면서 끝까지 가는 모각코.',
  },
  b: {
    title: '혼자 하면 늘어지는 공부, 같이 하면 끝까지',
    body: '체크인과 목표 보드, 잔디로 4주 뒤에도 남아 있는 스터디를 만드세요.',
  },
} as const;

/** Static landing (SSG + cached featured list). Variant is chosen by proxy.ts via rewrite. */
export async function LandingPage({ variant }: { variant: keyof typeof COPY }) {
  const featured = await getFeaturedStudies();
  const copy = COPY[variant];
  return (
    <div className="space-y-16">
      <section className="space-y-6 py-12 text-center">
        <h1 className="text-4xl font-bold tracking-tight sm:text-5xl">{copy.title}</h1>
        <p className="mx-auto max-w-xl text-lg text-ink-soft">{copy.body}</p>
        <div className="flex justify-center gap-2">
          <Link href="/studies" className={buttonClass('primary')}>
            스터디 찾기
          </Link>
          <Link href="/app/studies/new" className={buttonClass('secondary')}>
            모각코 열기
          </Link>
        </div>
      </section>
      <section className="space-y-4">
        <h2 className="text-lg font-semibold">지금 모집 중</h2>
        {featured.length ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {featured.map((s) => (
              <StudyCard key={s.id} study={s} />
            ))}
          </div>
        ) : (
          <EmptyState title="아직 모집 중인 스터디가 없어요">첫 모각코를 열어 보세요.</EmptyState>
        )}
      </section>
    </div>
  );
}

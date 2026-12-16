import Link from 'next/link';
import { StudyCard } from '@/entities/study';
import { getFeaturedStudies } from '@/entities/study/server';
import { buttonClass, EmptyState } from '@/shared/ui';

const COPY = {
  a: {
    title: ['같이 앉아서,', '각자 코딩하기'],
    body: '오늘 할 일을 적고, 옆 사람이 하나씩 지워 가는 걸 보면서 끝까지 갑니다. 개발자 모각코를 위한 작은 도구예요.',
  },
  b: {
    title: ['혼자 하면 늘어지는 공부,', '같이 하면 끝까지'],
    body: '체크인하고, 목표를 올리고, 잔디를 채웁니다. 4주 뒤에도 남아 있는 스터디를 만들어 보세요.',
  },
} as const;

const STEPS = [
  ['세션에 들어와 체크인', '시작 10분 전부터 체크인할 수 있어요. 출석은 자동으로 기록됩니다.'],
  [
    '오늘의 목표를 올리기',
    '할 일을 적고 끝낼 때마다 체크하면, 같은 세션의 모두에게 바로 보입니다.',
  ],
  ['잔디와 연속 기록', '참여한 날마다 프로필 잔디가 채워지고 연속 참여 일수가 쌓여요.'],
] as const;

/** A small, static snapshot of the session board used as the hero visual. */
function BoardSnapshot() {
  const people = [
    {
      name: '지민',
      goals: [
        ['로그인 API 붙이기', true],
        ['통합 테스트 작성', true],
        ['에러 처리 정리', false],
      ],
    },
    {
      name: '현우',
      goals: [
        ['백준 3문제', true],
        ['회고 블로그 초안', false],
      ],
    },
  ] as const;
  return (
    <div className="w-full max-w-md justify-self-end rounded-xl border border-line bg-white text-left">
      <div className="flex items-center gap-2 border-b border-line px-5 py-3 text-xs">
        <span className="size-1.5 rounded-full bg-emerald-500" />
        <span className="font-medium text-ink-soft">화요일 저녁 모각코 · 4명 접속</span>
        <span className="ml-auto font-mono font-semibold tabular-nums text-brand-600">18:42</span>
      </div>
      <div className="divide-y divide-line">
        {people.map((p) => (
          <div key={p.name} className="space-y-2 px-5 py-4">
            <p className="text-[13px] font-semibold text-ink">{p.name}</p>
            {p.goals.map(([g, done]) => (
              <p key={g} className="flex items-center gap-2.5 text-sm">
                <span
                  className={`grid size-4 place-items-center rounded-[4px] ${done ? 'bg-brand-600 text-white' : 'border border-gray-300'}`}
                >
                  {done ? (
                    <svg viewBox="0 0 12 12" className="size-2.5" aria-hidden>
                      <path
                        d="M2.5 6.2l2.3 2.3 4.7-5"
                        stroke="currentColor"
                        strokeWidth={1.8}
                        fill="none"
                      />
                    </svg>
                  ) : null}
                </span>
                <span className={done ? 'text-muted line-through decoration-gray-300' : 'text-ink'}>
                  {g}
                </span>
              </p>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

/** Static landing (SSG + cached featured list). Variant is chosen by proxy.ts via rewrite. */
export async function LandingPage({ variant }: { variant: keyof typeof COPY }) {
  const featured = await getFeaturedStudies();
  const copy = COPY[variant];
  return (
    <div className="space-y-20 pb-6">
      <section className="grid items-center gap-12 pt-4 lg:grid-cols-2">
        <div className="space-y-6">
          <h1 className="text-[40px] font-bold leading-[1.25] tracking-[-0.035em] text-ink sm:text-[48px]">
            {copy.title[0]}
            <br />
            <span className="text-brand-600">{copy.title[1]}</span>
          </h1>
          <p className="max-w-[26rem] text-base leading-[1.75] text-ink-soft">{copy.body}</p>
          <div className="flex flex-wrap gap-2 pt-2">
            <Link href="/studies" className={buttonClass('primary', 'lg')}>
              스터디 둘러보기
            </Link>
            <Link href="/app/studies/new" className={buttonClass('secondary', 'lg')}>
              모각코 열기
            </Link>
          </div>
        </div>
        <BoardSnapshot />
      </section>

      <section className="grid gap-8 border-t border-line pt-12 lg:grid-cols-[16rem_1fr]">
        <h2 className="text-xl font-bold">이렇게 진행돼요</h2>
        <ol className="divide-y divide-line">
          {STEPS.map(([title, body], i) => (
            <li
              key={title}
              className="grid gap-1 py-4 first:pt-0 sm:grid-cols-[2.5rem_12rem_1fr] sm:gap-4"
            >
              <span className="font-mono text-sm text-muted">{String(i + 1).padStart(2, '0')}</span>
              <span className="font-semibold text-ink">{title}</span>
              <span className="text-sm leading-relaxed text-ink-soft">{body}</span>
            </li>
          ))}
        </ol>
      </section>

      <section className="space-y-6 border-t border-line pt-12">
        <div className="flex items-baseline justify-between">
          <h2 className="text-xl font-bold">지금 모집 중</h2>
          <Link href="/studies" className="text-sm font-medium text-ink-soft hover:text-brand-600">
            전체 보기
          </Link>
        </div>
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

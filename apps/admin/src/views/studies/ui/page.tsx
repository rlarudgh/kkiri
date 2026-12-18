import { AdminStudyListQuery, type StudyStatus } from '@kkiri/schema';
import { StudyStatusForm } from '@/features/moderate-study';
import { adminRead } from '@/shared/api';
import { formatDate } from '@/shared/lib';
import { Badge, EmptyState, NextPageLink, PageHeader, SearchForm, Select } from '@/shared/ui';

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

const STATUS: Record<StudyStatus, { label: string; tone: 'brand' | 'success' | 'neutral' }> = {
  recruiting: { label: '모집 중', tone: 'brand' },
  active: { label: '진행 중', tone: 'success' },
  archived: { label: '보관', tone: 'neutral' },
};

export async function StudiesPage({ searchParams }: { searchParams: SearchParams }) {
  const parsed = AdminStudyListQuery.safeParse(await searchParams);
  const q = parsed.success ? parsed.data : AdminStudyListQuery.parse({});
  const page = await adminRead((api) => api.admin.studies(q));

  return (
    <div className="space-y-6">
      <PageHeader
        title="스터디"
        description="보관하면 공개 목록·상세·초대 링크에서 사라지고, 언제든 되돌릴 수 있어요."
      />
      <SearchForm q={q.q} placeholder="이름 또는 주소">
        <div className="w-36">
          <Select name="status" defaultValue={q.status ?? ''} aria-label="상태">
            <option value="">모든 상태</option>
            {Object.entries(STATUS).map(([value, s]) => (
              <option key={value} value={value}>
                {s.label}
              </option>
            ))}
          </Select>
        </div>
      </SearchForm>
      {page.items.length === 0 ? (
        <EmptyState title="조건에 맞는 스터디가 없어요">검색어나 상태를 바꿔 보세요.</EmptyState>
      ) : (
        <div className="divide-y divide-line rounded-xl border border-line bg-white">
          {page.items.map((s) => (
            <div key={s.id} className="flex flex-wrap items-center gap-x-6 gap-y-3 px-6 py-4">
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex items-center gap-2">
                  <span className="truncate font-semibold text-ink">{s.title}</span>
                  <Badge tone={STATUS[s.status].tone}>{STATUS[s.status].label}</Badge>
                </div>
                <p className="text-[13px] text-muted">
                  /{s.slug} · 스터디장 {s.owner ? `@${s.owner.username}` : '없음'} · 멤버{' '}
                  <span className="tabular-nums">{s.memberCount}</span>명 ·{' '}
                  {formatDate(s.createdAt)} 개설
                </p>
              </div>
              <StudyStatusForm id={s.id} status={s.status} title={s.title} />
            </div>
          ))}
        </div>
      )}
      <NextPageLink
        path="/studies"
        params={{ q: q.q, status: q.status }}
        cursor={page.nextCursor}
      />
    </div>
  );
}

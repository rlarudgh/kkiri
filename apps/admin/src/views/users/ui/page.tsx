import { AdminUserListQuery } from '@kkiri/schema';
import { SuspendControl } from '@/features/moderate-user';
import { adminRead } from '@/shared/api';
import { formatDate } from '@/shared/lib';
import { Badge, EmptyState, NextPageLink, PageHeader, SearchForm, Select } from '@/shared/ui';

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export async function UsersPage({ searchParams }: { searchParams: SearchParams }) {
  const raw = await searchParams;
  // An empty select value means "all"; drop it before parsing the boolean.
  const parsed = AdminUserListQuery.safeParse({ ...raw, suspended: raw.suspended || undefined });
  const q = parsed.success ? parsed.data : AdminUserListQuery.parse({});
  const page = await adminRead((api) => api.admin.users(q));
  const filter = q.suspended === undefined ? '' : String(q.suspended);

  return (
    <div className="space-y-6">
      <PageHeader
        title="사용자"
        description="정지하면 모든 기기에서 바로 로그아웃되고, 해제할 때까지 로그인할 수 없어요."
      />
      <SearchForm q={q.q} placeholder="아이디 또는 이름">
        <div className="w-36">
          <Select name="suspended" defaultValue={filter} aria-label="정지 여부">
            <option value="">모든 사용자</option>
            <option value="false">활성</option>
            <option value="true">정지됨</option>
          </Select>
        </div>
      </SearchForm>
      {page.items.length === 0 ? (
        <EmptyState title="조건에 맞는 사용자가 없어요">검색어나 필터를 바꿔 보세요.</EmptyState>
      ) : (
        <div className="divide-y divide-line rounded-xl border border-line bg-white">
          {page.items.map((u) => (
            <div key={u.id} className="flex flex-wrap items-center gap-x-6 gap-y-3 px-6 py-4">
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex items-center gap-2">
                  <span className="truncate font-semibold text-ink">@{u.username}</span>
                  {u.displayName ? (
                    <span className="truncate text-sm text-ink-soft">{u.displayName}</span>
                  ) : null}
                  {u.role === 'admin' ? <Badge tone="brand">관리자</Badge> : null}
                  {u.suspendedAt ? <Badge tone="warn">정지됨</Badge> : null}
                </div>
                <p className="text-[13px] text-muted">
                  참여 스터디 <span className="tabular-nums">{u.studyCount}</span>개 ·{' '}
                  {formatDate(u.createdAt)} 가입
                  {u.suspendedAt ? ` · ${formatDate(u.suspendedAt)} 정지` : ''}
                </p>
              </div>
              {u.role === 'admin' ? null : (
                <SuspendControl
                  id={u.id}
                  username={u.username}
                  suspended={Boolean(u.suspendedAt)}
                />
              )}
            </div>
          ))}
        </div>
      )}
      <NextPageLink
        path="/users"
        params={{ q: q.q, suspended: q.suspended }}
        cursor={page.nextCursor}
      />
    </div>
  );
}

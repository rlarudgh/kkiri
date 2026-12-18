'use client';

import { queryKeys } from '@kkiri/api-client';
import type { MemberWithStats } from '@kkiri/schema';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/shared/api';
import { Avatar, Badge, Button, EmptyState, toast } from '@/shared/ui';

const rate = (m: MemberWithStats) =>
  m.attendance.total ? `${Math.round((m.attendance.attended / m.attendance.total) * 100)}%` : '-';

export function MemberList({ studyId, initial }: { studyId: string; initial: MemberWithStats[] }) {
  const qc = useQueryClient();
  const { data: members = initial } = useQuery({
    queryKey: queryKeys.members(studyId),
    queryFn: () => api.studies.members(studyId),
    initialData: initial,
  });
  const decide = useMutation({
    mutationFn: (v: { id: string; status: 'approved' | 'rejected' }) =>
      api.memberships.decide(v.id, { status: v.status }),
    onSuccess: (_, v) => toast(v.status === 'approved' ? '신청을 승인했어요' : '신청을 거절했어요'),
    onSettled: () => qc.invalidateQueries({ queryKey: queryKeys.members(studyId) }),
  });

  const pending = members.filter((m) => m.status === 'pending');
  const approved = members.filter((m) => m.status === 'approved');
  return (
    <div className="space-y-6">
      <section className="space-y-2">
        <h3 className="text-sm font-semibold text-ink">신청 대기 {pending.length}</h3>
        {pending.length === 0 ? (
          <EmptyState title="대기 중인 신청이 없어요" />
        ) : (
          <ul className="divide-y divide-line rounded-xl border border-line">
            {pending.map((m) => (
              <li key={m.id} className="flex items-center gap-3 p-3">
                <Avatar src={m.user.avatarUrl} name={m.user.username} />
                <div className="flex-1">
                  <p className="text-sm font-medium">{m.user.username}</p>
                  {m.appliedMessage ? (
                    <p className="text-xs text-muted">{m.appliedMessage}</p>
                  ) : null}
                </div>
                <Button
                  size="sm"
                  onClick={() => decide.mutate({ id: m.id, status: 'approved' })}
                  disabled={decide.isPending}
                >
                  승인
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => decide.mutate({ id: m.id, status: 'rejected' })}
                  disabled={decide.isPending}
                >
                  거절
                </Button>
              </li>
            ))}
          </ul>
        )}
        {decide.error ? <p className="text-sm text-red-600">{decide.error.message}</p> : null}
      </section>
      <section className="space-y-2">
        <h3 className="text-sm font-semibold text-ink">멤버 {approved.length}</h3>
        <table className="w-full text-sm">
          <thead className="text-left text-xs text-muted">
            <tr>
              <th className="py-2 font-medium">이름</th>
              <th className="py-2 font-medium">역할</th>
              <th className="py-2 text-right font-medium">출석</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {approved.map((m) => (
              <tr key={m.id}>
                <td className="py-2">
                  <span className="inline-flex items-center gap-2">
                    <Avatar src={m.user.avatarUrl} name={m.user.username} size={22} />
                    {m.user.username}
                  </span>
                </td>
                <td className="py-2">
                  {m.role === 'owner' ? <Badge tone="brand">운영자</Badge> : '멤버'}
                </td>
                <td className="py-2 text-right tabular-nums">
                  {m.attendance.attended}/{m.attendance.total} ({rate(m)})
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}

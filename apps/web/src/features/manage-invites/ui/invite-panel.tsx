'use client';

import { isApiError, queryKeys } from '@kkiri/api-client';
import type { Invite } from '@kkiri/schema';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { api } from '@/shared/api';
import { publicEnv } from '@/shared/config';
import { formatDateTime } from '@/shared/lib';
import { Button, EmptyState, ErrorText, Select, Skeleton, toast } from '@/shared/ui';

const LIFETIMES = [
  { value: '1', label: '1일' },
  { value: '7', label: '7일' },
  { value: '30', label: '30일' },
  { value: 'never', label: '만료 없음' },
] as const;

const inviteUrl = (code: string) => `${publicEnv.siteUrl}/i/${code}`;

function InviteRow({
  invite,
  timezone,
  onRevoke,
  revoking,
}: {
  invite: Invite;
  timezone: string;
  onRevoke: () => void;
  revoking: boolean;
}) {
  const [copy, setCopy] = useState<'idle' | 'copied' | 'failed'>('idle');
  useEffect(() => {
    if (copy !== 'copied') return;
    const timer = setTimeout(() => setCopy('idle'), 1500);
    return () => clearTimeout(timer);
  }, [copy]);
  const copyLink = () =>
    navigator.clipboard.writeText(inviteUrl(invite.code)).then(
      () => setCopy('copied'),
      () => setCopy('failed'),
    );
  return (
    <li className="flex items-center gap-3 p-3">
      <div className="min-w-0 flex-1">
        <p className="truncate font-mono text-sm text-ink select-all">{inviteUrl(invite.code)}</p>
        <p role="status" className="text-xs text-muted">
          {copy === 'failed'
            ? '복사하지 못했어요. 주소를 직접 선택해 복사해 주세요.'
            : invite.expiresAt
              ? `${formatDateTime(invite.expiresAt, timezone)}까지`
              : '만료 없음'}
        </p>
      </div>
      <Button size="sm" variant="secondary" onClick={copyLink}>
        {copy === 'copied' ? '복사됨' : '복사'}
      </Button>
      <Button size="sm" variant="danger" onClick={onRevoke} disabled={revoking}>
        삭제
      </Button>
    </li>
  );
}

/** Owner's invite links: anyone with a link joins without approval (capacity still applies). */
export function InvitePanel({ studyId, timezone }: { studyId: string; timezone: string }) {
  const qc = useQueryClient();
  const [lifetime, setLifetime] = useState<(typeof LIFETIMES)[number]['value']>('7');
  const {
    data: invites,
    isPending,
    isError,
  } = useQuery({
    queryKey: queryKeys.invites(studyId),
    queryFn: () => api.invites.list(studyId),
  });
  const refresh = () => qc.invalidateQueries({ queryKey: queryKeys.invites(studyId) });
  const create = useMutation({
    mutationFn: () =>
      api.invites.create(studyId, {
        expiresInDays: lifetime === 'never' ? null : Number(lifetime),
      }),
    onSuccess: () => toast('초대 링크를 만들었어요'),
    onSettled: refresh,
  });
  const revoke = useMutation({
    mutationFn: (code: string) => api.invites.revoke(code),
    onSuccess: () => toast('초대 링크를 삭제했어요'),
    onSettled: refresh,
  });
  const error = create.error ?? revoke.error;

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted">링크로 들어온 사람은 승인 없이 바로 멤버가 돼요.</p>
      <div className="flex items-center gap-2">
        <Select
          aria-label="링크 유효 기간"
          className="w-36"
          value={lifetime}
          onChange={(e) => setLifetime(e.target.value as typeof lifetime)}
        >
          {LIFETIMES.map((l) => (
            <option key={l.value} value={l.value}>
              {l.label}
            </option>
          ))}
        </Select>
        <Button onClick={() => create.mutate()} disabled={create.isPending}>
          {create.isPending ? '만드는 중…' : '초대 링크 만들기'}
        </Button>
      </div>
      {isPending ? (
        <Skeleton className="h-16" />
      ) : isError ? (
        <ErrorText>초대 링크를 불러오지 못했어요. 새로고침해 주세요.</ErrorText>
      ) : !invites.length ? (
        <EmptyState title="사용 중인 초대 링크가 없어요" />
      ) : (
        <ul className="divide-y divide-line rounded-xl border border-line">
          {invites.map((invite) => (
            <InviteRow
              key={invite.code}
              invite={invite}
              timezone={timezone}
              onRevoke={() => revoke.mutate(invite.code)}
              revoking={revoke.isPending && revoke.variables === invite.code}
            />
          ))}
        </ul>
      )}
      <ErrorText>
        {error
          ? isApiError(error)
            ? error.message
            : '요청을 처리하지 못했어요. 잠시 후 다시 시도해 주세요.'
          : null}
      </ErrorText>
    </div>
  );
}

'use client';

import { isApiError, queryKeys } from '@kkiri/api-client';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { api } from '@/shared/api';
import { Button, ErrorText, toast } from '@/shared/ui';

export function AcceptInviteButton({ code }: { code: string }) {
  const router = useRouter();
  const qc = useQueryClient();
  const accept = useMutation({
    mutationFn: () => api.invites.accept(code),
    onSuccess: async (m) => {
      toast(`${m.study.title}에 참여했어요`);
      await qc.invalidateQueries({ queryKey: queryKeys.myMemberships() });
      router.push('/app');
    },
  });
  return (
    <div className="space-y-3">
      <Button
        size="lg"
        className="w-full"
        onClick={() => accept.mutate()}
        disabled={accept.isPending || accept.isSuccess}
      >
        {accept.isPending || accept.isSuccess ? '참여하는 중…' : '스터디 참여하기'}
      </Button>
      <ErrorText>
        {accept.error
          ? isApiError(accept.error)
            ? accept.error.message
            : '참여하지 못했어요. 잠시 후 다시 시도해 주세요.'
          : null}
      </ErrorText>
    </div>
  );
}

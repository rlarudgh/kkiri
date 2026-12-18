'use client';

import { isApiError } from '@kkiri/api-client';
import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { api } from '@/shared/api';
import { Button, ErrorText, Textarea, toast } from '@/shared/ui';

export function ApplyForm({ studyId }: { studyId: string }) {
  const [message, setMessage] = useState('');
  const apply = useMutation({
    mutationFn: () => api.studies.apply(studyId, { message: message || undefined }),
    onSuccess: () => toast('참여 신청을 보냈어요'),
  });

  if (apply.isSuccess) {
    return (
      <p className="text-sm text-emerald-700">신청했습니다. 운영자가 승인하면 참여할 수 있어요.</p>
    );
  }
  const error = apply.error
    ? isApiError(apply.error)
      ? apply.error.message
      : '신청하지 못했습니다. 잠시 후 다시 시도해 주세요.'
    : '';
  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        apply.mutate();
      }}
    >
      <Textarea
        rows={3}
        maxLength={500}
        value={message}
        onChange={(e) => setMessage(e.target.value)}
        placeholder="한 줄 소개 (선택)"
      />
      <Button type="submit" className="w-full" disabled={apply.isPending}>
        {apply.isPending ? '신청 중…' : '참여 신청하기'}
      </Button>
      <ErrorText>{error}</ErrorText>
    </form>
  );
}

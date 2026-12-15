'use client';

import { newIdempotencyKey } from '@kkiri/api-client';
import { useAddGoal } from '@kkiri/api-client/react';
import { useState } from 'react';
import { api } from '@/shared/api';
import { Button, Input } from '@/shared/ui';

export function AddGoalForm({
  sessionId,
  userId,
  disabled,
}: {
  sessionId: string;
  userId: string;
  disabled?: boolean;
}) {
  const [content, setContent] = useState('');
  const add = useAddGoal(api, sessionId, userId);
  return (
    <form
      className="flex gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        const value = content.trim();
        if (!value) return;
        add.mutate({ content: value, tempId: `temp-${newIdempotencyKey()}` });
        setContent('');
      }}
    >
      <Input
        value={content}
        onChange={(e) => setContent(e.target.value)}
        maxLength={200}
        placeholder={disabled ? '목표를 더 바꿀 수 없는 세션입니다' : '오늘의 목표를 적어 보세요'}
        disabled={disabled}
        aria-label="새 목표"
      />
      <Button type="submit" disabled={disabled || !content.trim()}>
        추가
      </Button>
    </form>
  );
}

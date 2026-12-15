'use client';

import { isApiError, queryKeys } from '@kkiri/api-client';
import { toLocalDate } from '@kkiri/domain';
import { CreateRecurrenceInput } from '@kkiri/schema';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { type FormEvent, useState } from 'react';
import { api } from '@/shared/api';
import { Button, ErrorText, Field, Input } from '@/shared/ui';

const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];

/** Weekly schedule; the API materializes 8 weeks of sessions in the study's timezone. */
export function ScheduleForm({ studyId, timezone }: { studyId: string; timezone: string }) {
  const qc = useQueryClient();
  const [today] = useState(() => toLocalDate(new Date(), timezone));
  const [days, setDays] = useState<number[]>([]);
  const [error, setError] = useState('');
  const create = useMutation({
    mutationFn: (input: CreateRecurrenceInput) => api.studies.createRecurrence(studyId, input),
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.studySessions(studyId) }),
  });

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const parsed = CreateRecurrenceInput.safeParse({
      weekdays: days,
      startTime: f.get('startTime'),
      durationMin: Number(f.get('durationMin')),
      startsOn: f.get('startsOn'),
      until: f.get('until') || null,
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? '입력값을 확인해 주세요.');
      return;
    }
    setError('');
    create.mutate(parsed.data);
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <fieldset>
        <legend className="mb-1.5 text-sm font-medium">요일</legend>
        <div className="flex gap-1.5">
          {WEEKDAYS.map((label, i) => {
            const on = days.includes(i);
            return (
              <button
                key={label}
                type="button"
                aria-pressed={on}
                onClick={() => setDays((d) => (on ? d.filter((x) => x !== i) : [...d, i]))}
                className={`size-9 rounded-lg border text-sm ${on ? 'border-brand-600 bg-brand-600 text-white' : 'border-line bg-surface'}`}
              >
                {label}
              </button>
            );
          })}
        </div>
      </fieldset>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="시작 시각">
          <Input type="time" name="startTime" defaultValue="20:00" required />
        </Field>
        <Field label="진행 시간(분)">
          <Input type="number" name="durationMin" min={30} max={480} step={30} defaultValue={120} />
        </Field>
        <Field label="시작일">
          <Input type="date" name="startsOn" defaultValue={today} required />
        </Field>
        <Field label="종료일" hint="비우면 계속 반복">
          <Input type="date" name="until" />
        </Field>
      </div>
      <ErrorText>
        {error || (create.error && isApiError(create.error) ? create.error.message : '')}
      </ErrorText>
      {create.data ? (
        <p className="text-sm text-emerald-700">
          앞으로 8주간 세션 {create.data.created}개를 만들었어요.
        </p>
      ) : null}
      <Button type="submit" disabled={create.isPending || days.length === 0}>
        반복 일정 추가
      </Button>
    </form>
  );
}

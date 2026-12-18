'use client';

import { isApiError } from '@kkiri/api-client';
import { CreateStudyInput, Tag } from '@kkiri/schema';
import { useMutation } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { type FormEvent, useState } from 'react';
import { api } from '@/shared/api';
import { Button, ErrorText, Field, Input, Select, TagInput, Textarea } from '@/shared/ui';

const MAX_TAGS = 10;
const parseTag = (raw: string) => Tag.safeParse(raw).data ?? null;

type Errors = Partial<Record<string, string>>;

/** Validates with the same Zod schema the API uses, so messages match server-side rules. */
export function CreateStudyForm() {
  const router = useRouter();
  const [errors, setErrors] = useState<Errors>({});
  const [tags, setTags] = useState<string[]>([]);
  const create = useMutation({
    mutationFn: api.studies.create,
    onSuccess: (study) => router.push(`/app/studies/${study.id}/manage`),
  });

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const parsed = CreateStudyInput.safeParse({
      slug: f.get('slug'),
      title: f.get('title'),
      description: f.get('description'),
      tags,
      mode: f.get('mode'),
      region: f.get('region') || null,
      capacity: Number(f.get('capacity')),
    });
    if (!parsed.success) {
      setErrors(Object.fromEntries(parsed.error.issues.map((i) => [String(i.path[0]), i.message])));
      return;
    }
    setErrors({});
    create.mutate(parsed.data);
  }

  const serverError = create.error
    ? isApiError(create.error)
      ? create.error.message
      : '만들지 못했습니다.'
    : '';
  return (
    <form onSubmit={onSubmit} className="space-y-5" noValidate>
      <Field label="스터디 이름" error={errors.title}>
        <Input name="title" maxLength={80} placeholder="React 저녁 모각코" required />
      </Field>
      <Field
        label="주소"
        hint="kkiri.dev/studies/ 뒤에 붙을 이름 (영문 소문자, 숫자, -)"
        error={errors.slug}
      >
        <Input name="slug" maxLength={60} placeholder="react-evening" required />
      </Field>
      <Field label="소개" error={errors.description}>
        <Textarea
          name="description"
          rows={6}
          maxLength={5000}
          placeholder="무엇을, 언제, 어떻게 하는 모임인지 적어 주세요."
          required
        />
      </Field>
      <Field
        label="태그"
        hint={`Enter로 추가, 클릭하면 삭제돼요 (최대 ${MAX_TAGS}개)`}
        error={errors.tags}
      >
        <TagInput
          value={tags}
          onChange={setTags}
          parse={parseTag}
          invalidHint="공백 없이 24자 이내로, 글자·숫자와 + # . - 만 쓸 수 있어요."
          max={MAX_TAGS}
          placeholder="태그를 입력하세요"
        />
      </Field>
      <div className="grid gap-5 sm:grid-cols-3">
        <Field label="진행 방식" error={errors.mode}>
          <Select name="mode" defaultValue="online">
            <option value="online">온라인</option>
            <option value="offline">오프라인</option>
            <option value="hybrid">온·오프라인</option>
          </Select>
        </Field>
        <Field label="지역" hint="오프라인이면 필수" error={errors.region}>
          <Input name="region" maxLength={40} placeholder="강남" />
        </Field>
        <Field label="정원" error={errors.capacity}>
          <Input name="capacity" type="number" min={2} max={50} defaultValue={8} />
        </Field>
      </div>
      <ErrorText>{serverError}</ErrorText>
      <Button type="submit" disabled={create.isPending}>
        {create.isPending ? '만드는 중…' : '스터디 만들기'}
      </Button>
    </form>
  );
}

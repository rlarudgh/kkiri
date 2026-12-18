'use server';

import { AdminUpdateStudyInput, Id } from '@kkiri/schema';
import { revalidatePath } from 'next/cache';
import { type ActionResult, adminWrite } from '@/shared/api';

const STATUS_LABEL = { recruiting: '모집 중', active: '진행 중', archived: '보관' } as const;

export async function setStudyStatusAction(_: ActionResult, form: FormData): Promise<ActionResult> {
  const id = Id.safeParse(form.get('id'));
  const input = AdminUpdateStudyInput.safeParse({ status: form.get('status') });
  if (!id.success || !input.success) return { ok: false, error: '잘못된 요청이에요.' };
  const result = await adminWrite(
    (api) => api.admin.updateStudy(id.data, input.data),
    `상태를 '${STATUS_LABEL[input.data.status]}'(으)로 바꿨어요.`,
  );
  if (result?.ok) revalidatePath('/studies');
  return result;
}

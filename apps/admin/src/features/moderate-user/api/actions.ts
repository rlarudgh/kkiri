'use server';

import { AdminUpdateUserInput, Id } from '@kkiri/schema';
import { revalidatePath } from 'next/cache';
import { type ActionResult, adminWrite } from '@/shared/api';

export async function setSuspendedAction(_: ActionResult, form: FormData): Promise<ActionResult> {
  const id = Id.safeParse(form.get('id'));
  const input = AdminUpdateUserInput.safeParse({ suspended: form.get('suspended') === 'true' });
  if (!id.success || !input.success) return { ok: false, error: '잘못된 요청이에요.' };
  const result = await adminWrite(
    (api) => api.admin.updateUser(id.data, input.data),
    input.data.suspended ? '정지했어요. 모든 기기에서 로그아웃됐어요.' : '정지를 해제했어요.',
  );
  if (result?.ok) revalidatePath('/users');
  return result;
}

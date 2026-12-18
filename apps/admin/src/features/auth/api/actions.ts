'use server';

import { redirect } from 'next/navigation';
import { z } from 'zod';
import { adminApi, publicApi } from '@/shared/api';
import { serverEnv } from '@/shared/config';
import { endSession, startSession } from './session';

const DevLoginForm = z.object({ username: z.string().regex(/^[a-zA-Z0-9-]{1,39}$/) });

export type DevLoginState = { error: string } | null;

/** Local only (ADMIN_DEV_LOGIN=true and the API's DEV_LOGIN=true). */
export async function devLoginAction(_: DevLoginState, form: FormData): Promise<DevLoginState> {
  if (!serverEnv.devLogin()) return { error: '개발용 로그인이 꺼져 있어요.' };
  const parsed = DevLoginForm.safeParse({ username: form.get('username') });
  if (!parsed.success) return { error: '영문, 숫자, - 로 된 아이디를 입력해 주세요.' };
  const res = await publicApi()
    .request<{ token: string }>('/auth/dev-login', {
      method: 'POST',
      body: { username: parsed.data.username, client: 'admin' },
    })
    .catch(() => null);
  if (!res) return { error: '로그인하지 못했어요. 관리자 권한이 있는 계정인지 확인해 주세요.' };
  await startSession(res.token);
  redirect('/');
}

/** Ends the API session too, so the token stops working even if it leaked. */
export async function logoutAction() {
  await (await adminApi()).me.logout().catch(() => undefined);
  await endSession();
  redirect('/login');
}

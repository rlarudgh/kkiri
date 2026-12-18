'use client';

import { useActionState } from 'react';
import { Button, buttonClass, cn, ErrorText, Input } from '@/shared/ui';
import { devLoginAction, type DevLoginState } from '../api/actions';

/** GitHub login (always) and the development login form (only with ADMIN_DEV_LOGIN=true). */
export function LoginPanel({ devLogin }: { devLogin: boolean }) {
  const [state, action, pending] = useActionState<DevLoginState, FormData>(devLoginAction, null);
  return (
    <div className="space-y-6">
      {/* Plain link: /auth/start is a route handler that redirects to GitHub. */}
      <a href="/auth/start" className={cn(buttonClass('primary'), 'w-full')}>
        GitHub로 로그인
      </a>
      {devLogin ? (
        <form action={action} className="space-y-3 rounded-xl border border-dashed border-line p-4">
          <p className="text-xs font-medium text-muted">개발용 로그인 (로컬 전용)</p>
          <Input
            name="username"
            placeholder="관리자 아이디"
            pattern="[a-zA-Z0-9-]{1,39}"
            required
            aria-label="개발용 아이디"
          />
          <Button type="submit" variant="secondary" className="w-full" disabled={pending}>
            {pending ? '로그인 중…' : '이 아이디로 로그인'}
          </Button>
          <ErrorText>{state?.error}</ErrorText>
        </form>
      ) : null}
    </div>
  );
}

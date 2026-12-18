'use client';

import { safeNextPath } from '@kkiri/domain';
import { Problem } from '@kkiri/schema';
import { useSearchParams } from 'next/navigation';
import { type FormEvent, useState } from 'react';
import { publicEnv } from '@/shared/config';
import { Button, buttonClass, ErrorText, Input } from '@/shared/ui';

const SUSPENDED = '이용이 정지된 계정이에요. 운영자에게 문의해 주세요.';

/** GitHub login (always) and the development login form (only with NEXT_PUBLIC_DEV_LOGIN=true). */
export function LoginOptions() {
  const params = useSearchParams();
  const next = safeNextPath(params.get('next'));
  // Set by the API's OAuth callback when it refuses the login.
  const refused = params.get('error') === 'ACCOUNT_SUSPENDED' ? SUSPENDED : '';
  const [username, setUsername] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function devLogin(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const res = await fetch(`${publicEnv.apiUrl}/auth/dev-login`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ username }),
      });
      if (res.status === 403) {
        const body: unknown = await res.json().catch(() => null);
        const parsed = Problem.safeParse(body);
        setError(
          parsed.success && parsed.data.code === 'ACCOUNT_SUSPENDED'
            ? SUSPENDED
            : '로그인할 수 없는 계정이에요.',
        );
        setBusy(false);
        return;
      }
      if (!res.ok) throw new Error(String(res.status));
      window.location.assign(next);
    } catch {
      setError('로그인하지 못했습니다. API 서버가 실행 중인지 확인해 주세요.');
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <ErrorText>{refused}</ErrorText>
      <a
        href={`${publicEnv.apiUrl}/auth/github?next=${encodeURIComponent(next)}`}
        className={buttonClass('primary') + ' w-full'}
      >
        GitHub로 계속하기
      </a>
      {publicEnv.devLogin ? (
        <form
          onSubmit={devLogin}
          className="space-y-3 rounded-xl border border-dashed border-line p-4"
        >
          <p className="text-xs font-medium text-muted">개발용 로그인 (로컬 전용)</p>
          <Input
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder="아무 아이디 (예: alice)"
            pattern="[a-zA-Z0-9-]{1,39}"
            required
            aria-label="개발용 아이디"
          />
          <Button type="submit" variant="secondary" className="w-full" disabled={busy}>
            {busy ? '로그인 중…' : '이 아이디로 로그인'}
          </Button>
          <ErrorText>{error}</ErrorText>
        </form>
      ) : null}
    </div>
  );
}

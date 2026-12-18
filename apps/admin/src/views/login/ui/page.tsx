import { LoginPanel } from '@/features/auth';
import { serverEnv } from '@/shared/config';
import { Card, ErrorText } from '@/shared/ui';

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

const MESSAGES: Record<string, string> = {
  FORBIDDEN: '관리자 권한이 있는 계정만 로그인할 수 있어요.',
  ACCOUNT_SUSPENDED: '이용이 정지된 계정이에요.',
  EXPIRED: '로그인이 만료됐어요. 다시 로그인해 주세요. (8시간마다 다시 로그인해요)',
  FAILED: '로그인하지 못했어요. 다시 시도해 주세요.',
};

export async function LoginPage({ searchParams }: { searchParams: SearchParams }) {
  const { error } = await searchParams;
  const message = typeof error === 'string' ? (MESSAGES[error] ?? MESSAGES.FAILED) : '';
  return (
    <main className="mx-auto w-full max-w-md px-5 py-20">
      <Card className="space-y-6 p-9">
        <div className="space-y-2">
          <h1 className="text-[26px] font-bold tracking-tight text-ink">kkiri 관리</h1>
          <p className="text-sm text-muted">관리자 계정으로만 들어올 수 있어요.</p>
        </div>
        <ErrorText>{message}</ErrorText>
        <LoginPanel devLogin={serverEnv.devLogin()} />
      </Card>
    </main>
  );
}

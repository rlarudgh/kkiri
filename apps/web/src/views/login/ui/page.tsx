import { Suspense } from 'react';
import { LoginOptions } from '@/features/auth';
import { Card, Skeleton } from '@/shared/ui';

export function LoginPage() {
  return (
    <div className="relative mx-auto max-w-md py-10">
      <Card className="space-y-8 p-9">
        <div className="space-y-2">
          <h1 className="text-2xl font-bold tracking-tight">kkiri 시작하기</h1>
          <p className="text-sm text-muted">개발자 모각코는 GitHub 계정 하나면 충분해요.</p>
        </div>
        <Suspense fallback={<Skeleton className="h-10" />}>
          <LoginOptions />
        </Suspense>
      </Card>
    </div>
  );
}

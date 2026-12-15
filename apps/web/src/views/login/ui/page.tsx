import { Suspense } from 'react';
import { LoginOptions } from '@/features/auth';
import { Card, Skeleton } from '@/shared/ui';

export function LoginPage() {
  return (
    <div className="mx-auto max-w-sm py-12">
      <Card className="space-y-6 p-8">
        <div className="space-y-1 text-center">
          <h1 className="text-xl font-bold">kkiri 시작하기</h1>
          <p className="text-sm text-muted">개발자 모각코는 GitHub 계정 하나면 충분해요.</p>
        </div>
        <Suspense fallback={<Skeleton className="h-10" />}>
          <LoginOptions />
        </Suspense>
      </Card>
    </div>
  );
}

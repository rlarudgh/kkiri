'use client';

import { Button, Card } from '@/shared/ui';

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="mx-auto w-full max-w-md px-5 py-20">
      <Card className="space-y-4" role="alert">
        <h1 className="text-[20px] font-bold text-ink">불러오지 못했어요</h1>
        <p className="text-sm text-ink-soft">
          API 서버가 실행 중인지 확인한 뒤 다시 시도해 주세요.
        </p>
        <Button onClick={reset}>다시 시도</Button>
      </Card>
    </main>
  );
}

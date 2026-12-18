import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { Toaster } from '@/shared/ui';
import 'pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css';
import '@/app/styles/globals.css';

export const metadata: Metadata = {
  title: 'kkiri 관리',
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="ko">
      <body className="flex min-h-dvh flex-col bg-subtle">
        {children}
        <Toaster />
      </body>
    </html>
  );
}

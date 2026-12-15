import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { QueryProvider } from '@/app';
import { publicEnv } from '@/shared/config';
import { SiteHeader } from '@/widgets/site-header';
import '@/app/styles/globals.css';

export const metadata: Metadata = {
  metadataBase: new URL(publicEnv.siteUrl),
  title: { default: 'kkiri · 개발자 모각코', template: '%s' },
  description: '목표를 올리고 서로의 진행을 실시간으로 보며 함께 코딩하는 개발자 스터디 플랫폼',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="ko">
      <body className="min-h-dvh antialiased">
        <QueryProvider>
          <SiteHeader />
          <main className="mx-auto max-w-5xl px-4 py-8">{children}</main>
        </QueryProvider>
      </body>
    </html>
  );
}

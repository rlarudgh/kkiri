import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { QueryProvider } from '@/app';
import { publicEnv } from '@/shared/config';
import { Toaster } from '@/shared/ui';
import { SiteFooter, SiteHeader } from '@/widgets/site-header';
import 'pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css';
import '@/app/styles/globals.css';

export const metadata: Metadata = {
  metadataBase: new URL(publicEnv.siteUrl),
  title: { default: 'kkiri · 개발자 모각코', template: '%s' },
  description: '목표를 올리고 서로의 진행을 실시간으로 보며 함께 코딩하는 개발자 스터디 플랫폼',
};

/** viewport-fit=cover lets the app shell's webview draw under the notch (safe areas apply). */
export const viewport: Viewport = { viewportFit: 'cover', themeColor: '#ffffff' };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="ko">
      <body className="flex min-h-dvh flex-col">
        <QueryProvider>
          <SiteHeader />
          <main className="mx-auto w-full max-w-6xl flex-1 px-5 py-10 sm:px-8">{children}</main>
          <SiteFooter />
          <Toaster />
        </QueryProvider>
      </body>
    </html>
  );
}

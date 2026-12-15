import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { LandingPage } from '@/views/landing';

const VARIANTS = ['a', 'b'] as const;
type Variant = (typeof VARIANTS)[number];
const isVariant = (v: string): v is Variant => (VARIANTS as readonly string[]).includes(v);

export const metadata: Metadata = { alternates: { canonical: '/' } };

/** Landing A/B: proxy.ts rewrites "/" to "/landing/a" or "/landing/b"; both are prerendered. */
export function generateStaticParams() {
  return VARIANTS.map((variant) => ({ variant }));
}

async function Landing({ params }: Pick<PageProps<'/landing/[variant]'>, 'params'>) {
  const { variant } = await params;
  if (!isVariant(variant)) notFound();
  return <LandingPage variant={variant} />;
}

export default function Page({ params }: PageProps<'/landing/[variant]'>) {
  return (
    <Suspense>
      <Landing params={params} />
    </Suspense>
  );
}

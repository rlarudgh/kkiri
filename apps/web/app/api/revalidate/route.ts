import { revalidateTag } from 'next/cache';
import { NextResponse } from 'next/server';
import { RevalidateBody, secretMatches } from '@/shared/lib/revalidate';

/** Called by the API's revalidate queue after a study/user change: invalidates cached pages by tag. */
export async function POST(request: Request) {
  if (!secretMatches(request.headers.get('x-revalidate-secret'), process.env.REVALIDATE_SECRET)) {
    return NextResponse.json({ ok: false }, { status: 401 });
  }
  const parsed = RevalidateBody.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ ok: false }, { status: 400 });
  for (const tag of parsed.data.tags) revalidateTag(tag, 'max');
  return NextResponse.json({ ok: true, revalidated: parsed.data.tags });
}

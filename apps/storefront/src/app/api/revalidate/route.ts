import crypto from 'node:crypto';
import { revalidatePath, revalidateTag } from 'next/cache';
import { NextResponse } from 'next/server';

const EXPECTED_SECRET =
  process.env.REVALIDATE_SECRET || 'trak-internal-revalidate-secret';

function safeCompare(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export async function POST(request: Request) {
  const incoming = request.headers.get('x-revalidate-secret') || '';
  if (!incoming || !safeCompare(incoming, EXPECTED_SECRET)) {
    return NextResponse.json(
      { error: { code: 'UNAUTHORIZED', message: 'Invalid revalidation secret' } },
      { status: 401 }
    );
  }

  let body: { tags?: unknown; paths?: unknown } = {};
  try {
    body = (await request.json()) as { tags?: unknown; paths?: unknown };
  } catch {
    body = {};
  }

  const tags = Array.isArray(body.tags)
    ? body.tags.filter((t): t is string => typeof t === 'string' && t.length > 0 && t.length <= 120)
    : [];
  const paths = Array.isArray(body.paths)
    ? body.paths.filter((p): p is string => typeof p === 'string' && p.startsWith('/') && p.length <= 180)
    : [];

  for (const tag of tags) {
    revalidateTag(tag);
  }
  for (const p of paths) {
    revalidatePath(p);
  }

  return NextResponse.json({
    ok: true,
    revalidated: { tags, paths },
  });
}

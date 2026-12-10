import { NextRequest, NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function GET(_req: NextRequest, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  if (!id || id.length > 200) {
    return NextResponse.json({ data: null, error: 'Invalid product id.' }, { status: 400 });
  }

  const base = (process.env.NEXT_PUBLIC_SUPABASE_URL || '').replace(/\/$/, '');
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '';
  if (!base || !key) {
    return NextResponse.json({ data: null, error: 'Product service is not configured.' }, { status: 503 });
  }

  const query = new URLSearchParams({ select: 'id,gallery_images', id: `eq.${id}`, limit: '1' });
  const response = await fetch(`${base}/rest/v1/products?${query.toString()}`, {
    headers: { apikey: key, Authorization: `Bearer ${key}` },
    cache: 'no-store',
  });
  if (!response.ok) {
    return NextResponse.json({ data: null, error: 'Could not load product gallery.' }, { status: 502 });
  }
  const rows = await response.json();
  const row = Array.isArray(rows) ? rows[0] : null;
  return NextResponse.json(
    { data: row ? { id: row.id, gallery_images: Array.isArray(row.gallery_images) ? row.gallery_images : [] } : null, error: row ? '' : 'Product not found.' },
    { status: row ? 200 : 404, headers: { 'Cache-Control': 'public, max-age=60, s-maxage=300, stale-while-revalidate=600' } },
  );
}

import { NextRequest, NextResponse } from 'next/server';
import { verifyAdminRequest } from '@/lib/admin-server';
import { adminSupabaseRest } from '@/lib/supabase-admin';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

const TARGET_PREFIX = 'Asford Red';

async function authorize(req: NextRequest) {
  const result = await verifyAdminRequest(req);
  return result.ok ? null : result.error || 'Admin login required.';
}

export async function GET(req: NextRequest) {
  const error = await authorize(req);
  if (error) return NextResponse.json({ error }, { status: 401 });

  // Restrict this tool to the five Asford Red products only.
  const result = await adminSupabaseRest(
    `products?select=id,name,image,gallery_images&name=ilike.${encodeURIComponent('*Asford Red*')}&order=name.asc&limit=20`
  );
  if (result.error) return NextResponse.json({ error: result.error }, { status: 502 });
  const rows = Array.isArray(result.data)
    ? result.data.filter((row: any) => typeof row.name === 'string' && row.name.toLowerCase().startsWith(TARGET_PREFIX.toLowerCase()))
    : [];
  return NextResponse.json({ products: rows, count: rows.length });
}

export async function POST(req: NextRequest) {
  const error = await authorize(req);
  if (error) return NextResponse.json({ error }, { status: 401 });

  const body = await req.json().catch(() => null);
  if (!body?.backupConfirmed || !Array.isArray(body?.updates) || body.updates.length < 1 || body.updates.length > 5) {
    return NextResponse.json({ error: 'A downloaded backup confirmation and 1–5 targeted updates are required.' }, { status: 400 });
  }

  const results: Array<{ id: string; name: string; updated: boolean; error?: string }> = [];
  for (const item of body.updates) {
    if (!item?.id || typeof item?.name !== 'string' || !item.name.toLowerCase().startsWith(TARGET_PREFIX.toLowerCase())) {
      results.push({ id: String(item?.id || ''), name: String(item?.name || ''), updated: false, error: 'Product is outside the approved Asford Red target.' });
      continue;
    }
    const patch: Record<string, unknown> = {};
    if (typeof item.image === 'string') patch.image = item.image;
    if (Array.isArray(item.gallery_images)) patch.gallery_images = item.gallery_images;
    if (!Object.keys(patch).length) {
      results.push({ id: String(item.id), name: item.name, updated: false, error: 'No valid image fields supplied.' });
      continue;
    }
    const saved = await adminSupabaseRest(
      `products?id=eq.${encodeURIComponent(String(item.id))}&name=eq.${encodeURIComponent(item.name)}`,
      { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify(patch) }
    );
    results.push({ id: String(item.id), name: item.name, updated: !saved.error, ...(saved.error ? { error: saved.error } : {}) });
  }
  return NextResponse.json({ results, updated: results.filter((r) => r.updated).length, failed: results.filter((r) => !r.updated).length });
}

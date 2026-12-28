import { NextRequest, NextResponse } from 'next/server';
import { verifyAdminRequest } from '@/lib/admin-server';
import { adminSupabaseRest } from '@/lib/supabase-admin';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

// Short server-side cache to avoid repeatedly transferring the full product
// catalog from Supabase for visitors who request the API within this window.
// This cache is process-local (best-effort on serverless deployments).
const PRODUCT_CACHE_TTL_MS = 60_000;
const PRODUCT_CACHE_CONTROL = 'public, max-age=10, s-maxage=60, stale-while-revalidate=60';
let productCache: { data: any; expiresAt: number } | null = null;
function invalidateProductCache() { productCache = null; }

function getEnvError() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return 'Missing NEXT_PUBLIC_SUPABASE_URL or NEXT_PUBLIC_SUPABASE_ANON_KEY.';
  return '';
}

async function supabaseRest(path: string, init?: RequestInit) {
  const base = (process.env.NEXT_PUBLIC_SUPABASE_URL || '').replace(/\/$/, '');
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '';
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);
  try {
    const res = await fetch(`${base}/rest/v1/${path}`, {
      ...init,
      signal: controller.signal,
      cache: 'no-store',
      headers: {
        apikey: key,
        Authorization: `Bearer ${key}`,
        'Content-Type': 'application/json',
        ...(init?.headers || {}),
      },
    });
    const text = await res.text();
    let json: any = null;
    try { json = text ? JSON.parse(text) : null; } catch { json = text; }
    if (!res.ok) return { data: null, error: json?.message || json?.error || text || `Supabase REST error ${res.status}` };
    return { data: json, error: '' };
  } catch (err: any) {
    return { data: null, error: err?.name === 'AbortError' ? 'Product request timed out on server.' : (err?.message || 'Product request failed.') };
  } finally {
    clearTimeout(timer);
  }
}

export async function GET(req: NextRequest) {
  const requestedId = new URL(req.url).searchParams.get('id');
  const forceFresh = new URL(req.url).searchParams.get('fresh') === '1';
  if (forceFresh && !requestedId) {
    const admin = await verifyAdminRequest(req);
    if (!admin.ok) return NextResponse.json({ data: null, error: admin.error }, { status: 401, headers: { 'Cache-Control': 'no-store' } });
  }
  if (requestedId) {
    const admin = await verifyAdminRequest(req);
    if (!admin.ok) return NextResponse.json({ data: null, error: admin.error }, { status: 401, headers: { 'Cache-Control': 'no-store' } });
    const detailFields = [
      'id', 'name', 'family', 'category', 'audience', 'best_seller', 'notes', 'price', 'size', 'image',
      'gallery_images', 'rating', 'reviews', 'stock', 'tag', 'description',
      'variants', 'promo', 'event', 'sale_price', 'active', 'hero_enabled',
      'hero_badge', 'hero_title', 'hero_description', 'hero_button_text',
      'hero_button_link', 'hero_order', 'upcoming_enabled', 'upcoming_badge',
      'upcoming_description', 'upcoming_order',
    ].join(',');
    const detail = await adminSupabaseRest(`products?select=${detailFields}&id=eq.${encodeURIComponent(requestedId)}&limit=1`);
    if (detail.error) return NextResponse.json({ data: null, error: detail.error }, { status: 502, headers: { 'Cache-Control': 'no-store' } });
    const row = Array.isArray(detail.data) ? detail.data[0] || null : null;
    return NextResponse.json({ data: row, error: row ? '' : 'Product not found.' }, { status: row ? 200 : 404, headers: { 'Cache-Control': 'no-store' } });
  }

  if (!forceFresh && productCache && productCache.expiresAt > Date.now()) {
    return NextResponse.json(productCache.data, {
      status: 200,
      headers: { 'Cache-Control': PRODUCT_CACHE_CONTROL, 'X-Products-Cache': 'HIT' },
    });
  }
  const missing = getEnvError();
  if (missing) return NextResponse.json({ data: [], error: missing }, { status: 200 });

  // Request only fields needed for catalog cards and cap the response. Product
  // gallery arrays are loaded separately for a single product detail or admin edit.
  const fields = [
    'id', 'name', 'family', 'category', 'audience', 'best_seller', 'notes', 'price', 'size', 'image',
    'rating', 'reviews', 'stock', 'tag', 'description',
    'variants', 'promo', 'event', 'sale_price', 'active', 'hero_enabled',
    'hero_badge', 'hero_title', 'hero_description', 'hero_button_text',
    'hero_button_link', 'hero_order', 'upcoming_enabled', 'upcoming_badge',
    'upcoming_description', 'upcoming_order',
  ].join(',');
  const result = await supabaseRest(`products?select=${fields}&order=created_at.desc&limit=250`);
  if (!result.error && Array.isArray(result.data)) productCache = { data: result, expiresAt: Date.now() + PRODUCT_CACHE_TTL_MS };
  return NextResponse.json(result, {
    status: 200,
    headers: {
      'Cache-Control': forceFresh ? 'no-store' : PRODUCT_CACHE_CONTROL,
      'X-Products-Cache': forceFresh ? 'BYPASS' : 'MISS',
    },
  });
}

export async function POST(req: NextRequest) {
  const missing = getEnvError();
  if (missing) return NextResponse.json({ data: null, error: missing }, { status: 200 });
  const admin = await verifyAdminRequest(req);
  if (!admin.ok) return NextResponse.json({ data: null, error: admin.error }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  const incoming = Array.isArray(body?.rows) ? body.rows : [body?.row || body];
  if (!incoming.length || incoming.length > 250 || incoming.some((row: any) => !row?.id || !row?.name)) {
    return NextResponse.json({ data: null, error: 'One to 250 valid products are required.' }, { status: 400 });
  }
  const cleanRows = incoming.map((row: any) => ({ ...row, category: row.category || 'perfumes', active: row.active !== false }));
  invalidateProductCache();
  return NextResponse.json(await adminSupabaseRest('products?on_conflict=id', {
    method: 'POST',
    headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
    body: JSON.stringify(cleanRows),
  }), { status: 200 });
}

export async function DELETE(req: NextRequest) {
  const missing = getEnvError();
  if (missing) return NextResponse.json({ data: null, error: missing }, { status: 200 });
  const admin = await verifyAdminRequest(req);
  if (!admin.ok) return NextResponse.json({ data: null, error: admin.error }, { status: 401 });
  const url = new URL(req.url);
  const id = url.searchParams.get('id');
  if (!id) return NextResponse.json({ data: null, error: 'Product id is required.' }, { status: 200 });
  invalidateProductCache();
  return NextResponse.json(await adminSupabaseRest(`products?id=eq.${encodeURIComponent(id)}`, {
    method: 'DELETE',
    headers: { Prefer: 'return=minimal' },
  }), { status: 200 });
}

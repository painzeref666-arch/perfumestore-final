import { NextRequest, NextResponse } from 'next/server';
import { adminSupabaseRest, isAdminSupabaseConfigured } from '@/lib/supabase-admin';
import { verifyCustomerRequest } from '@/lib/customer-server';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function GET(req: NextRequest) {
  if (!isAdminSupabaseConfigured()) return NextResponse.json({ error: 'Wishlist is temporarily unavailable.' }, { status: 503 });
  const auth = await verifyCustomerRequest(req);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: 401 });
  const result = await adminSupabaseRest(`wishlists?select=product_id&user_id=eq.${encodeURIComponent(auth.user.id)}&limit=500`);
  if (result.error) return NextResponse.json({ error: 'Could not load your wishlist.' }, { status: 502 });
  return NextResponse.json({ data: result.data || [] }, { headers: { 'Cache-Control': 'no-store, private', Vary: 'Authorization' } });
}

export async function POST(req: NextRequest) {
  if (!isAdminSupabaseConfigured()) return NextResponse.json({ error: 'Wishlist is temporarily unavailable.' }, { status: 503 });
  const auth = await verifyCustomerRequest(req);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  const productId = String(body?.product_id || '').trim();
  if (!productId || productId.length > 200) return NextResponse.json({ error: 'A valid product is required.' }, { status: 400 });
  const result = await adminSupabaseRest('wishlists?on_conflict=user_id,product_id', {
    method: 'POST',
    headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
    body: JSON.stringify({ user_id: auth.user.id, product_id: productId }),
  });
  if (result.error) return NextResponse.json({ error: 'Could not save this wishlist item.' }, { status: 502 });
  return NextResponse.json({ ok: true });
}

export async function DELETE(req: NextRequest) {
  if (!isAdminSupabaseConfigured()) return NextResponse.json({ error: 'Wishlist is temporarily unavailable.' }, { status: 503 });
  const auth = await verifyCustomerRequest(req);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: 401 });
  const productId = String(new URL(req.url).searchParams.get('product_id') || '').trim();
  if (!productId || productId.length > 200) return NextResponse.json({ error: 'A valid product is required.' }, { status: 400 });
  const result = await adminSupabaseRest(`wishlists?user_id=eq.${encodeURIComponent(auth.user.id)}&product_id=eq.${encodeURIComponent(productId)}`, {
    method: 'DELETE',
    headers: { Prefer: 'return=minimal' },
  });
  if (result.error) return NextResponse.json({ error: 'Could not remove this wishlist item.' }, { status: 502 });
  return NextResponse.json({ ok: true });
}

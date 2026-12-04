import { NextRequest, NextResponse } from 'next/server';
import { adminSupabaseRest, isAdminSupabaseConfigured } from '@/lib/supabase-admin';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

const customerFields = [
  'id', 'created_at', 'tracking_code', 'customer_name', 'customer_email',
  'customer_phone', 'customer_address', 'items', 'subtotal', 'shipping_fee',
  'shipping', 'discount', 'total', 'payment_status', 'order_status', 'status',
  'courier_name', 'tracking_number', 'estimated_delivery', 'delivery_notes',
  'shipping_method'
].join(',');

export async function GET(req: NextRequest) {
  if (!isAdminSupabaseConfigured()) {
    return NextResponse.json({ error: 'Order history is temporarily unavailable.' }, { status: 503 });
  }
  const token = (req.headers.get('authorization') || '').match(/^Bearer\\s+(.+)$/i)?.[1];
  if (!token) return NextResponse.json({ error: 'Please sign in to view your orders.' }, { status: 401 });

  const base = (process.env.NEXT_PUBLIC_SUPABASE_URL || '').replace(/\\/$/, '');
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '';
  if (!base || !anon) return NextResponse.json({ error: 'Authentication service is unavailable.' }, { status: 503 });

  try {
    const auth = await fetch(`${base}/auth/v1/user`, {
      cache: 'no-store',
      headers: { apikey: anon, Authorization: `Bearer ${token}` },
    });
    if (!auth.ok) return NextResponse.json({ error: 'Your session expired. Please sign in again.' }, { status: 401 });
    const user = await auth.json();
    const email = String(user?.email || '').trim().toLowerCase();
    if (!email) return NextResponse.json({ error: 'Your account has no verified email address.' }, { status: 403 });

    const result = await adminSupabaseRest(
      `orders?select=${customerFields}&customer_email=eq.${encodeURIComponent(email)}&order=created_at.desc&limit=100`
    );
    if (result.error) return NextResponse.json({ error: 'Could not load your order history.' }, { status: 502 });
    return NextResponse.json({ data: result.data || [] }, {
      headers: { 'Cache-Control': 'no-store, private', Vary: 'Authorization' },
    });
  } catch {
    return NextResponse.json({ error: 'Could not load your order history.' }, { status: 502 });
  }
}

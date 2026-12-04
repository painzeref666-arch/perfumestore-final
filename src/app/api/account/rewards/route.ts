import { NextRequest, NextResponse } from 'next/server';
import { adminSupabaseRest, isAdminSupabaseConfigured } from '@/lib/supabase-admin';
import { verifyCustomerRequest } from '@/lib/customer-server';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function GET(req: NextRequest) {
  if (!isAdminSupabaseConfigured()) return NextResponse.json({ error: 'Rewards are temporarily unavailable.' }, { status: 503 });
  const auth = await verifyCustomerRequest(req);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: 401 });
  // Use only columns already confirmed by the working customer order-history API.
  // Avoid selecting optional amount aliases that may not exist in this project's orders table.
  const fields = 'id,total,payment_status,order_status,created_at';
  const result = await adminSupabaseRest(`orders?select=${fields}&customer_email=eq.${encodeURIComponent(auth.user.email)}&order=created_at.desc&limit=50`);
  if (result.error) return NextResponse.json({ error: 'Could not load your rewards activity.' }, { status: 502 });
  return NextResponse.json({ data: result.data || [] }, { headers: { 'Cache-Control': 'no-store, private', Vary: 'Authorization' } });
}

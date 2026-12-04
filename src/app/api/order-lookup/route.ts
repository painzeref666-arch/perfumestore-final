import { NextRequest, NextResponse } from 'next/server';
import { adminSupabaseRest, isAdminSupabaseConfigured } from '@/lib/supabase-admin';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const invoiceFields = [
  'id', 'created_at', 'tracking_code', 'customer_name', 'customer_email',
  'customer_phone', 'customer_address', 'customer', 'items', 'subtotal',
  'shipping_fee', 'shipping', 'discount', 'total', 'payment_status',
  'order_status', 'status', 'courier_name', 'tracking_number',
  'estimated_delivery', 'delivery_notes', 'shipping_method'
].join(',');

function normalizePhone(value: unknown) {
  const raw = String(value ?? '').trim();
  const onlyDigits = raw.replace(/\D/g, '');

  // Normalize Philippine mobile formats to the same canonical form:
  // 09617432748, 639617432748, +639617432748, and 9617432748
  // all become 639617432748.
  if (onlyDigits.startsWith('09') && onlyDigits.length === 11) {
    return `63${onlyDigits.slice(1)}`;
  }
  if (onlyDigits.startsWith('9') && onlyDigits.length === 10) {
    return `63${onlyDigits}`;
  }
  if (onlyDigits.startsWith('63') && onlyDigits.length === 12) {
    return onlyDigits;
  }

  // Preserve other country formats as digits-only.
  return onlyDigits;
}

export async function POST(req: NextRequest) {
  if (!isAdminSupabaseConfigured()) {
    return NextResponse.json({ error: 'Order lookup is temporarily unavailable.' }, { status: 503 });
  }
  try {
    const body = await req.json();
    const identifier = String(body?.identifier || '').trim();
    const email = String(body?.email || '').trim().toLowerCase();
    const phone = String(body?.phone || '').trim();
    if (!identifier || identifier.length > 100 || !/^[A-Za-z0-9-]+$/.test(identifier)) {
      return NextResponse.json({ error: 'Enter a valid tracking code or order ID.' }, { status: 400 });
    }
    if (!/^\S+@\S+\.\S+$/.test(email) || normalizePhone(phone).length < 7) {
      return NextResponse.json({ error: 'Enter the email address and phone number used when placing the order.' }, { status: 400 });
    }

    const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(identifier);
    const filter = uuid ? `id=eq.${encodeURIComponent(identifier)}` : `tracking_code=eq.${encodeURIComponent(identifier)}`;
    const result = await adminSupabaseRest(`orders?select=${invoiceFields}&${filter}&customer_email=ilike.${encodeURIComponent(email)}&limit=1`);
    if (result.error) return NextResponse.json({ error: 'Unable to look up this order right now.' }, { status: 502 });
    const order = Array.isArray(result.data) ? result.data[0] : null;
    if (!order || normalizePhone(order.customer_phone) !== normalizePhone(phone)) {
      return NextResponse.json({ error: 'We could not verify an order with those details. Check your tracking code, email, and phone number.' }, { status: 404 });
    }

    // Return only customer-facing tracking and invoice fields. Never return payment proof,
    // payment reference, internal notes, or inventory/admin-only fields.
    return NextResponse.json({ data: order }, {
      status: 200,
      headers: { 'Cache-Control': 'no-store, private', 'Vary': 'Cookie' },
    });
  } catch {
    return NextResponse.json({ error: 'Invalid order lookup request.' }, { status: 400 });
  }
}

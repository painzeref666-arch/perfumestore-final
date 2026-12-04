import { NextRequest, NextResponse } from 'next/server';
import { adminSupabaseRest, isAdminSupabaseConfigured, uploadPrivatePaymentProof } from '@/lib/supabase-admin';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function clean(value: unknown, max = 500) {
  return String(value ?? '').trim().slice(0, max);
}
function normalizePhilippineMobile(value: unknown) {
  const digits = String(value ?? '').replace(/\\D/g, '');
  if (digits.startsWith('09') && digits.length === 11) return `+63${digits.slice(1)}`;
  if (digits.startsWith('9') && digits.length === 10) return `+63${digits}`;
  if (digits.startsWith('63') && digits.length === 12) return `+${digits}`;
  if (digits.startsWith('0') && digits.length > 1) return `+63${digits.slice(1)}`;
  return digits ? `+${digits}` : '';
}
function makeTrackingCode() {
  return `EXO-${crypto.randomUUID().replace(/-/g, '').slice(0, 16).toUpperCase()}`;
}

export async function POST(req: NextRequest) {
  if (!isAdminSupabaseConfigured()) {
    return NextResponse.json({ error: 'Checkout is temporarily unavailable. Please contact the store.' }, { status: 503 });
  }
  try {
    const form = await req.formData();
    const first = clean(form.get('first_name'), 100);
    const last = clean(form.get('last_name'), 100);
    const email = clean(form.get('email'), 254).toLowerCase();
    const phone = normalizePhilippineMobile(clean(form.get('phone'), 40));
    const address = clean(form.get('address'), 1000);
    const region = clean(form.get('region'), 30);
    const paymentMethod = clean(form.get('payment_method'), 80);
    const paymentReference = clean(form.get('payment_reference'), 120);
    const itemsRaw = clean(form.get('items'), 20000);
    if (!first || !last || !/^\S+@\S+\.\S+$/.test(email) || !phone || !address) {
      return NextResponse.json({ error: 'Please provide complete and valid customer details.' }, { status: 400 });
    }
    if (!['NCR', 'Luzon', 'Visayas', 'Mindanao'].includes(region)) {
      return NextResponse.json({ error: 'Invalid delivery region.' }, { status: 400 });
    }
    if (!['GCash manual verification', 'Maya manual verification'].includes(paymentMethod)) {
      return NextResponse.json({ error: 'Invalid payment method.' }, { status: 400 });
    }
    let items: any[];
    try { items = JSON.parse(itemsRaw); } catch { items = []; }
    if (!Array.isArray(items) || !items.length || items.length > 100) {
      return NextResponse.json({ error: 'Your cart is empty or invalid.' }, { status: 400 });
    }
    const normalized = items.map((item) => {
      const quantity = Math.max(1, Math.min(100, Math.floor(Number(item.quantity || item.qty))));
      const unitPrice = Number(item.unit_price ?? item.price);
      if (!item.product_id || !clean(item.product_name || item.name, 200) || !Number.isFinite(unitPrice) || unitPrice < 0 || !Number.isInteger(quantity)) {
        throw new Error('One or more cart items are invalid.');
      }
      const name = clean(item.product_name || item.name, 200);
      const lineTotal = Math.round(unitPrice * quantity * 100) / 100;
      return { product_id: item.product_id, product_name: name, name, size: clean(item.size, 40), concentration: clean(item.concentration, 40), quantity, qty: quantity, unit_price: unitPrice, price: unitPrice, line_total: lineTotal, total: lineTotal };
    });
    const subtotal = normalized.reduce((sum, item) => sum + item.line_total, 0);
    const shipping = Number(form.get('shipping'));
    const discount = Number(form.get('discount'));
    const total = Number(form.get('total'));
    if (![shipping, discount, total].every(Number.isFinite) || shipping < 0 || discount < 0 || total < 0 || Math.abs(total - (subtotal + shipping - discount)) > 1) {
      return NextResponse.json({ error: 'Order total could not be validated. Please refresh your cart.' }, { status: 400 });
    }
    const proof = form.get('proof');
    if (!(proof instanceof File) || proof.size === 0) {
      return NextResponse.json({ error: 'Please upload your GCash/Maya payment screenshot.' }, { status: 400 });
    }
    const tracking = makeTrackingCode();
    const proofPath = await uploadPrivatePaymentProof(proof, tracking);
    const customerName = `${first} ${last}`.trim();
    const customer = { first_name: first, last_name: last, email, phone, address, region, payment_method: paymentMethod };
    const payload = {
      customer, items: normalized, subtotal, status: 'new',
      customer_email: email, customer_name: customerName, customer_phone: phone, customer_address: address,
      region, shipping_method: region === 'NCR' ? 'Metro Manila standard' : `${region} standard`,
      shipping_fee: shipping, shipping, discount, total, payment_method: paymentMethod,
      payment_status: 'For Verification', payment_reference: paymentReference,
      payment_proof_url: proofPath, payment_note: 'Customer uploaded manual payment proof. Admin verification required.',
      order_status: 'pending', tracking_code: tracking, tracking_number: '', inventory_deducted: false,
    };
    const saved = await adminSupabaseRest('orders?select=id,tracking_code', {
      method: 'POST',
      headers: { Prefer: 'return=representation' },
      body: JSON.stringify(payload),
    });
    if (saved.error || !Array.isArray(saved.data) || !saved.data[0]) {
      // Keep the proof private; do not expose its location in the error response.
      return NextResponse.json({ error: saved.error || 'Order could not be saved.' }, { status: 502 });
    }
    return NextResponse.json({ data: saved.data[0] }, { status: 201 });
  } catch (error: any) {
    return NextResponse.json({ error: error?.message || 'Checkout failed. Please try again.' }, { status: 400 });
  }
}

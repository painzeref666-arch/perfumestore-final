import { NextRequest, NextResponse } from 'next/server';
import { adminSupabaseRest, isAdminSupabaseConfigured } from '@/lib/supabase-admin';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const code = String(body?.code || '').trim().toUpperCase();
  const subtotal = Number(body?.subtotal || 0);
  if (!code || code.length > 64 || !Number.isFinite(subtotal) || subtotal < 0) {
    return NextResponse.json({ ok: false, discount: 0, message: 'Enter a valid coupon code.' }, { status: 400 });
  }

  if (isAdminSupabaseConfigured()) {
    const result = await adminSupabaseRest(`coupons?select=code,type,value,min_subtotal&code=eq.${encodeURIComponent(code)}&active=eq.true&limit=1`);
    if (!result.error && Array.isArray(result.data) && result.data.length) {
      const coupon = result.data[0];
      const min = Number(coupon.min_subtotal || 0);
      if (subtotal < min) return NextResponse.json({ ok: false, discount: 0, message: `Minimum order is ₱${min}.` });
      const raw = coupon.type === 'percent' ? subtotal * (Number(coupon.value || 0) / 100) : Number(coupon.value || 0);
      const discount = Math.min(subtotal, Math.max(0, Math.round(raw)));
      return NextResponse.json({ ok: true, discount, message: `${code} applied.` });
    }
  }

  if (code === 'WELCOME10') return NextResponse.json({ ok: true, discount: Math.round(subtotal * 0.1), message: 'WELCOME10 applied.' });
  if (code === 'FREESHIP') return NextResponse.json({ ok: true, discount: 0, message: 'Free shipping coupon accepted.' });
  return NextResponse.json({ ok: false, discount: 0, message: 'Coupon not found.' });
}

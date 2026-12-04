'use client';

import { FormEvent, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import Price from '@/components/Price';
import { useCart } from '@/context/CartContext';
import { isSupabaseConfigured, supabase, withTimeout, type CustomerDetails } from '@/lib/supabase';
import { computeShipping, makeTrackingCode, validateCoupon } from '@/lib/store-utils';
import { getCustomerProfile } from '@/lib/customer-ui-utils';

const regions = ['NCR', 'Luzon', 'Visayas', 'Mindanao'];
type CheckoutFormState = {
  first_name: string;
  last_name: string;
  email: string;
  phone: string;
  address: string;
};

const emptyCheckoutForm: CheckoutFormState = {
  first_name: '',
  last_name: '',
  email: '',
  phone: '',
  address: '',
};

export default function CheckoutPage() {
  const { items, subtotal, clearCart } = useCart();
  const [submitted, setSubmitted] = useState(false);
  const [submittedSummary, setSubmittedSummary] = useState<any>(null);
  const [orderId, setOrderId] = useState('');
  const [trackingCode, setTrackingCode] = useState('');
  const [trackingCopied, setTrackingCopied] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [region, setRegion] = useState('Luzon');
  const [coupon, setCoupon] = useState('');
  const [couponMessage, setCouponMessage] = useState('');
  const [discount, setDiscount] = useState(0);
  const [paymentMethod, setPaymentMethod] = useState('GCash manual verification');
  const [proofFile, setProofFile] = useState<File | null>(null);
  const [proofPreview, setProofPreview] = useState('');
  const [customerForm, setCustomerForm] = useState<CheckoutFormState>(emptyCheckoutForm);

  const perfumeQuantity = useMemo(() => items.reduce((sum, item) => sum + (String(item.product.category || '').toLowerCase() === 'perfumes' ? item.quantity : 0), 0), [items]);
  const cosmeticsQuantity = useMemo(() => items.reduce((sum, item) => sum + (String(item.product.category || '').toLowerCase() === 'cosmetics' ? item.quantity : 0), 0), [items]);
  const bulkDiscountEligible = perfumeQuantity >= 10 || cosmeticsQuantity >= 15;
  const bulkDiscount = bulkDiscountEligible ? Math.round(subtotal * 0.25 * 100) / 100 : 0;
  // Coupon and bulk discounts do not stack; apply whichever discount is higher.
  const appliedDiscount = Math.max(discount, bulkDiscount);
  const shipping = useMemo(() => (items.length === 0 ? 0 : computeShipping(subtotal, region)), [items.length, subtotal, region]);
  const total = Math.max(0, subtotal + shipping - appliedDiscount);
  const needsProof = paymentMethod.includes('GCash') || paymentMethod.includes('Maya');

  function updateCustomerField(field: keyof CheckoutFormState, value: string) {
    setCustomerForm((current) => ({ ...current, [field]: value }));
  }

  useEffect(() => {
    const profile = getCustomerProfile();
    const nameParts = profile.fullName.trim().split(/\s+/).filter(Boolean);
    const profileDefaults: CheckoutFormState = {
      first_name: nameParts[0] || '',
      last_name: nameParts.slice(1).join(' '),
      email: '',
      phone: profile.phone || '',
      address: [profile.address, profile.city, profile.province, profile.notes].filter(Boolean).join(', '),
    };

    setCustomerForm((current) => ({
      first_name: current.first_name || profileDefaults.first_name,
      last_name: current.last_name || profileDefaults.last_name,
      email: current.email || profileDefaults.email,
      phone: current.phone || profileDefaults.phone,
      address: current.address || profileDefaults.address,
    }));

    let active = true;
    async function loadAccountDefaults() {
      if (!supabase) return;

      const { data } = await withTimeout(
        supabase.auth.getUser(),
        5000,
        'Checkout account autofill'
      ).catch(() => ({ data: { user: null } as any }));

      if (!active || !data.user) return;

      let fullName = String(data.user.user_metadata?.full_name || '');
      let phone = String(data.user.user_metadata?.phone || '');

      try {
        const profileResult: any = await withTimeout(
          supabase.from('customer_profiles').select('full_name, phone').eq('id', data.user.id).maybeSingle(),
          5000,
          'Customer profile autofill'
        );
        fullName = profileResult?.data?.full_name || fullName;
        phone = profileResult?.data?.phone || phone;
      } catch {}

      const accountNameParts = fullName.trim().split(/\s+/).filter(Boolean);
      setCustomerForm((current) => ({
        first_name: current.first_name || accountNameParts[0] || '',
        last_name: current.last_name || accountNameParts.slice(1).join(' '),
        email: current.email || data.user.email || '',
        phone: current.phone || phone || '',
        address: current.address || profileDefaults.address,
      }));
    }

    loadAccountDefaults();
    return () => { active = false; };
  }, []);

  async function applyCoupon() {
    const result = await validateCoupon(coupon, subtotal);
    setDiscount(result.discount);
    setCouponMessage(result.message);
  }

  function handleProof(file: File | null) {
    setProofFile(file);
    setProofPreview('');
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => setProofPreview(String(reader.result));
    reader.readAsDataURL(file);
  }


  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setLoading(true);
    setError('');

    try {
      if (needsProof && !proofFile) {
        setError('Please upload your GCash/Maya payment screenshot before placing the order.');
        setLoading(false);
        return;
      }

      const form = new FormData(e.currentTarget);
      const customer: CustomerDetails & { region: string; payment_method: string } = {
        first_name: String(form.get('first_name') || ''),
        last_name: String(form.get('last_name') || ''),
        email: String(form.get('email') || ''),
        phone: String(form.get('phone') || ''),
        address: String(form.get('address') || ''),
        payment_method: paymentMethod,
        region,
      };

      const orderItems = items.map((i) => ({
        product_id: i.product.id,
        product_name: i.product.name,
        name: i.product.name,
        size: i.size,
        concentration: i.concentration,
        quantity: i.quantity,
        qty: i.quantity,
        unit_price: i.unitPrice,
        price: i.unitPrice,
        line_total: i.lineTotal,
        total: i.lineTotal,
      }));

      const code = makeTrackingCode();
      if (!isSupabaseConfigured || !supabase) {
        throw new Error('Checkout is temporarily unavailable because the store database is not connected.');
      }
      const checkoutData = new FormData();
      checkoutData.set('first_name', customer.first_name);
      checkoutData.set('last_name', customer.last_name);
      checkoutData.set('email', customer.email);
      checkoutData.set('phone', customer.phone);
      checkoutData.set('address', customer.address);
      checkoutData.set('region', region);
      checkoutData.set('payment_method', paymentMethod);
      checkoutData.set('payment_reference', String(form.get('payment_reference') || ''));
      checkoutData.set('items', JSON.stringify(orderItems));
      checkoutData.set('shipping', String(shipping));
      checkoutData.set('discount', String(appliedDiscount));
      checkoutData.set('total', String(total));
      if (proofFile) checkoutData.set('proof', proofFile);

      const response = await fetch('/api/checkout', { method: 'POST', body: checkoutData });
      const result = await response.json();
      if (!response.ok || result.error || !result.data) {
        throw new Error(result.error || 'Order save failed. Please try again.');
      }
      setOrderId(result.data.id || '');
      setTrackingCode(result.data.tracking_code || '');

      try {
        const notificationResponse = await fetch('/api/notifications/order-placed', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ trackingCode: result.data.tracking_code }),
        });
        if (!notificationResponse.ok) console.warn('Order email notification was not sent.');
      } catch (notificationError) {
        console.warn('Order email notification failed:', notificationError);
      }

      // Preserve the completed order summary before clearing the active cart.
      setSubmittedSummary({
        items: [...items],
        subtotal,
        shipping,
        discount: appliedDiscount,
        total,
        bulkDiscountEligible,
        perfumeQuantity,
        cosmeticsQuantity,
      });
      setSubmitted(true);
      clearCart();
    } catch (err: any) {
      setError(err?.message || 'Checkout failed. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="min-h-screen bg-[#F5F0E8] px-6 py-16 text-stone-950 dark:bg-[#11110F] dark:text-white">
      <div className="mx-auto max-w-6xl">
        <Link href="/products" className="font-bold text-amber-800">← Back to products</Link>
        <div className="mt-8 grid gap-8 lg:grid-cols-[1fr_420px]">
          <section className="rounded-[2rem] bg-white p-6 shadow-sm dark:bg-white/5 md:p-8">
            <p className="font-bold uppercase tracking-[.25em] text-amber-700">Checkout</p>
            <h1 className="mt-3 text-4xl font-black">Customer details</h1>
            <p className="mt-3 rounded-2xl bg-stone-100 p-4 text-sm font-bold text-stone-700 dark:bg-black/30 dark:text-white/70">Database status: {isSupabaseConfigured ? 'Supabase connected ✅' : 'Demo mode only ❌ .env.local not loaded'}</p>

            {submitted ? (
              <div className="mt-10 rounded-[2rem] bg-emerald-50 p-8 text-center text-emerald-900 dark:bg-emerald-500/10 dark:text-emerald-200">
                <h2 className="text-3xl font-black">Order submitted!</h2>
                <p className="mt-3">Order ID: <span className="font-black">{orderId}</span></p>
                <div className="mt-5 rounded-2xl border-2 border-amber-500 bg-amber-100 p-5 text-left text-amber-950 dark:bg-amber-500/15 dark:text-amber-100">
                  <p className="text-xs font-black uppercase tracking-[.25em]">Important · Save your tracking code</p>
                  <p className="mt-2 break-all text-xl font-black tracking-wide">{trackingCode}</p>
                  <p className="mt-2 text-sm">You will need this code plus your checkout email and phone number to verify your order on the public tracking page. You can also find this order again in My Account → My Orders when you sign in using the same email address.</p>
                  <button type="button" onClick={async () => { try { await navigator.clipboard.writeText(trackingCode); setTrackingCopied(true); } catch { setError('Please select and copy the tracking code manually.'); } }} className="mt-4 rounded-full bg-amber-800 px-5 py-3 text-sm font-black text-white">{trackingCopied ? 'Copied!' : 'Copy tracking code'}</button>
                </div>
                <p className="mt-4">Your payment proof was sent. Please wait for admin verification.</p>
                <div className="mt-6 flex flex-wrap justify-center gap-3">
                  <Link href={`/track?code=${encodeURIComponent(trackingCode)}`} className="rounded-full bg-stone-950 px-6 py-3 font-black text-white">Track your order</Link>
                  <Link href="/account" className="rounded-full bg-amber-700 px-6 py-3 font-black text-white">My Account / My Orders</Link>
                  <Link href={`/invoice/${orderId || trackingCode}`} className="rounded-full border border-amber-800 px-6 py-3 font-black text-amber-900 dark:text-amber-200">View invoice</Link>
                  <Link href="/products" className="rounded-full bg-emerald-700 px-6 py-3 font-black text-white">Shop again</Link>
                </div>
              </div>
            ) : (
              <form onSubmit={submit} className="mt-8 grid gap-4">
                {error && <p className="rounded-2xl bg-[#F3D6DB] p-4 font-bold text-[#201B16] dark:bg-[#8A0303]/10 dark:text-[#F3D6DB]">{error}</p>}
                <div className="grid gap-4 md:grid-cols-2">
                  <input id="checkout-first-name" name="first_name" autoComplete="given-name" required value={customerForm.first_name} onChange={(e) => updateCustomerField('first_name', e.target.value)} placeholder="First name" className="rounded-2xl border border-stone-200 px-5 py-4 dark:border-white/10 dark:bg-black/20" />
                  <input id="checkout-last-name" name="last_name" autoComplete="family-name" required value={customerForm.last_name} onChange={(e) => updateCustomerField('last_name', e.target.value)} placeholder="Last name" className="rounded-2xl border border-stone-200 px-5 py-4 dark:border-white/10 dark:bg-black/20" />
                </div>
                <input id="checkout-email" name="email" type="email" autoComplete="email" inputMode="email" required value={customerForm.email} onChange={(e) => updateCustomerField('email', e.target.value)} placeholder="Email address" className="rounded-2xl border border-stone-200 px-5 py-4 dark:border-white/10 dark:bg-black/20" />
                <input id="checkout-phone" name="phone" autoComplete="tel" inputMode="tel" required value={customerForm.phone} onChange={(e) => updateCustomerField('phone', e.target.value)} placeholder="Phone number" className="rounded-2xl border border-stone-200 px-5 py-4 dark:border-white/10 dark:bg-black/20" />
                <textarea id="checkout-address" name="address" autoComplete="street-address" required value={customerForm.address} onChange={(e) => updateCustomerField('address', e.target.value)} placeholder="Complete delivery address" className="h-28 rounded-2xl border border-stone-200 px-5 py-4 dark:border-white/10 dark:bg-black/20" />
                <select id="checkout-region" name="address_region" autoComplete="address-level1" value={region} onChange={(e)=>setRegion(e.target.value)} className="rounded-2xl border border-stone-200 px-5 py-4 dark:border-white/10 dark:bg-black/20">
                  {regions.map((r)=><option key={r}>{r}</option>)}
                </select>

                <div className="rounded-[2rem] border border-stone-200 p-4 dark:border-white/10 dark:bg-black/20">
                  <p className="font-black">Payment method</p>
                  <select id="checkout-payment-method" name="payment_method" autoComplete="off" required value={paymentMethod} onChange={(e)=>setPaymentMethod(e.target.value)} className="mt-3 w-full rounded-2xl border border-stone-200 px-5 py-4 dark:border-white/10 dark:bg-black/20">
                    <option>GCash manual verification</option>
                    <option>Maya manual verification</option>
                  </select>

                  {needsProof && (
                    <div className="mt-4 rounded-2xl bg-amber-50 p-4 text-amber-950 dark:bg-amber-500/10 dark:text-amber-100">
                      <h3 className="font-black">Manual payment instructions</h3>
                      <div className="mt-4 grid gap-4 sm:grid-cols-[160px_1fr]">
                        <div className="rounded-2xl bg-white p-3 shadow-sm">
                          <a href="/payment-qr.png" target="_blank" rel="noreferrer" title="Open full InstaPay QR"><img src="/payment-qr.png" alt="Security Bank InstaPay QR payment code" className="h-56 w-full rounded-xl bg-white object-contain p-2" /></a><a href="/payment-qr.png" download className="mt-3 block rounded-full bg-blue-600 px-4 py-2 text-center text-xs font-black text-white hover:bg-blue-500">Download / Save QR</a>
                        </div>
                        <div>
                          <p className="text-sm font-bold">Scan this InstaPay QR using GCash or Maya.</p>
                          <p className="mt-2 text-sm">Please verify the recipient details shown in your payment app before confirming the transfer.</p>
                          <p className="mt-2 text-xs font-bold opacity-80">Transfer fees may apply. Upload your payment receipt below for order verification.</p>
                        </div>
                      </div>
                      <input id="checkout-payment-reference" name="payment_reference" autoComplete="off" placeholder="Reference number / transaction ID" className="mt-4 w-full rounded-2xl border border-amber-200 px-5 py-4 text-stone-950 dark:border-white/10 dark:bg-black/20 dark:text-white" />
                      <label className="mt-4 block text-sm font-black">Upload payment screenshot</label>
                      <input type="file" accept="image/*" onChange={(e)=>handleProof(e.target.files?.[0] || null)} className="mt-2 w-full rounded-2xl border border-amber-200 bg-white px-4 py-3 text-sm text-stone-950 dark:border-white/10 dark:bg-black/20 dark:text-white" />
                      {proofPreview && <img src={proofPreview} alt="Payment proof preview" className="mt-4 max-h-56 w-full rounded-2xl object-cover" />}
                    </div>
                  )}
                </div>

                <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 dark:border-amber-500/20 dark:bg-amber-500/10">
                  <p className="font-black text-amber-900 dark:text-amber-100">Coupon</p>
                  <div className="mt-3 flex gap-2">
                    <input id="checkout-coupon" name="coupon_code" autoComplete="off" autoCapitalize="characters" value={coupon} onChange={(e)=>setCoupon(e.target.value)} placeholder="WELCOME10 or FREESHIP" className="min-w-0 flex-1 rounded-full border border-amber-200 px-5 py-3 dark:border-white/10 dark:bg-black/20" />
                    <button type="button" onClick={applyCoupon} className="rounded-full bg-amber-800 px-5 py-3 font-black text-white">Apply</button>
                  </div>
                  {couponMessage && <p className="mt-2 text-sm font-bold text-amber-900 dark:text-amber-100">{couponMessage}</p>}
                </div>
                <button disabled={items.length === 0 || loading} className="mt-4 rounded-full bg-stone-950 px-8 py-4 font-black text-white transition hover:bg-amber-800 disabled:cursor-not-allowed disabled:opacity-40 dark:bg-amber-700">{loading ? 'Placing order...' : 'Place Order'}</button>
              </form>
            )}
          </section>

          <aside className="h-fit rounded-[2rem] bg-stone-950 p-6 text-white shadow-xl md:p-8">
            <p className="font-bold uppercase tracking-[.25em] text-amber-300">Order summary</p>
            <div className="mt-6 space-y-4">
              {(submittedSummary?.items || items).length === 0 ? <p className="text-white/60">No items in cart.</p> : (submittedSummary?.items || items).map((i: any) => (
                <div key={i.key || `${i.product_id || i.product?.id}-${i.size}-${i.concentration}`} className="flex justify-between gap-4 border-b border-white/10 pb-4">
                  <div><p className="font-black">{i.product?.name || i.product_name || i.name}</p><p className="text-sm text-white/50">{i.size} • {i.concentration} • Qty {i.quantity || i.qty}</p></div>
                  <Price amount={i.lineTotal ?? i.line_total ?? i.total ?? 0} className="font-black" />
                </div>
              ))}
            </div>
            <div className="mt-6 space-y-3 text-white/75">
              <div className="flex justify-between"><span>Subtotal</span><Price amount={submittedSummary?.subtotal ?? subtotal} /></div>
              <div className="flex justify-between"><span>Shipping</span><Price amount={submittedSummary?.shipping ?? shipping} /></div>
              <div className="flex justify-between"><span>Discount{(submittedSummary?.bulkDiscountEligible ?? bulkDiscountEligible) ? ' (25% bulk)' : ''}</span><Price amount={-(submittedSummary?.discount ?? appliedDiscount)} /></div>
              {(submittedSummary?.bulkDiscountEligible ?? bulkDiscountEligible) && <p className="text-xs text-emerald-300">Bulk discount applied: {(submittedSummary?.perfumeQuantity ?? perfumeQuantity) >= 10 ? '10+ perfumes' : ''}{(submittedSummary?.perfumeQuantity ?? perfumeQuantity) >= 10 && (submittedSummary?.cosmeticsQuantity ?? cosmeticsQuantity) >= 15 ? ' and ' : ''}{(submittedSummary?.cosmeticsQuantity ?? cosmeticsQuantity) >= 15 ? '15+ cosmetics' : ''}. One 25% discount only.</p>}
            </div>
            <div className="mt-6 flex justify-between border-t border-white/10 pt-6 text-2xl font-black"><span>Total</span><Price amount={submittedSummary?.total ?? total} /></div>
          </aside>
        </div>
      </div>
    </main>
  );
}

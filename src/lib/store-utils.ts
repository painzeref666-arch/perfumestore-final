type CartLine = { product: { id: string; stock?: number }; quantity: number };

export function computeShipping(subtotal: number, region: string) {
  if (subtotal >= 3000) return 0;
  if (region === 'NCR') return 120;
  if (region === 'Luzon') return 180;
  if (region === 'Visayas') return 220;
  if (region === 'Mindanao') return 260;
  return 180;
}

export async function validateCoupon(code: string, subtotal: number) {
  const normalized = code.trim().toUpperCase();
  if (!normalized) return { ok: false, discount: 0, message: '' };
  try {
    const response = await fetch('/api/coupons/validate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      cache: 'no-store',
      body: JSON.stringify({ code: normalized, subtotal }),
    });
    const result = await response.json().catch(() => ({}));
    if (response.ok && typeof result.ok === 'boolean') return result;
  } catch {}
  return { ok: false, discount: 0, message: 'Coupon validation is temporarily unavailable. Please try again.' };
}

// Inventory deduction must be performed by the server-side order/payment workflow.
// This client helper is intentionally a no-op to prevent browser-side stock writes.
export async function deductInventory(_lines: CartLine[]) {
  return;
}

export function makeTrackingCode() {
  return `EXO-${Date.now().toString().slice(-8)}`;
}

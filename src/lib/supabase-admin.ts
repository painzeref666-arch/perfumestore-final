const supabaseUrl = (process.env.NEXT_PUBLIC_SUPABASE_URL || '').replace(/\/$/, '');
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || '';

export function isAdminSupabaseConfigured() {
  return Boolean(supabaseUrl && serviceKey);
}

export async function adminSupabaseRest(path: string, init: RequestInit = {}) {
  if (!isAdminSupabaseConfigured()) {
    return { data: null, error: 'Server-side Supabase configuration is missing.' };
  }
  const response = await fetch(`${supabaseUrl}/rest/v1/${path}`, {
    ...init,
    cache: 'no-store',
    headers: {
      apikey: serviceKey,
      Authorization: `Bearer ${serviceKey}`,
      'Content-Type': 'application/json',
      ...(init.headers || {}),
    },
  });
  const raw = await response.text();
  let data: any = null;
  try { data = raw ? JSON.parse(raw) : null; } catch { data = raw; }
  if (!response.ok) return { data: null, error: data?.message || data?.error || raw || `Supabase error ${response.status}` };
  return { data, error: '' };
}

export async function uploadPrivatePaymentProof(file: File, trackingCode: string) {
  if (!isAdminSupabaseConfigured()) throw new Error('Server-side Supabase configuration is missing.');
  const allowed = ['image/jpeg', 'image/png', 'image/webp'];
  if (!allowed.includes(file.type)) throw new Error('Payment proof must be JPG, PNG, or WEBP.');
  if (file.size > 5 * 1024 * 1024) throw new Error('Payment proof must be 5 MB or smaller.');
  const ext = file.type === 'image/png' ? 'png' : file.type === 'image/webp' ? 'webp' : 'jpg';
  const objectPath = `proofs/${trackingCode}-${crypto.randomUUID()}.${ext}`;
  const response = await fetch(`${supabaseUrl}/storage/v1/object/payment-proofs/${objectPath}`, {
    method: 'POST',
    headers: {
      apikey: serviceKey,
      Authorization: `Bearer ${serviceKey}`,
      'Content-Type': file.type,
      'x-upsert': 'false',
    },
    body: await file.arrayBuffer(),
    cache: 'no-store',
  });
  if (!response.ok) throw new Error(`Payment proof upload failed: ${await response.text()}`);
  return objectPath;
}

export async function createPaymentProofSignedUrl(storedValue: string, expiresIn = 300) {
  if (!storedValue) return '';

  // Support both the new private object paths and legacy public URLs already
  // stored in orders.payment_proof_url before the bucket is made private.
  let objectPath = storedValue;
  if (/^https?:\\/\\//i.test(storedValue)) {
    try {
      const parsed = new URL(storedValue);
      const marker = '/storage/v1/object/public/payment-proofs/';
      const markerIndex = parsed.pathname.indexOf(marker);
      if (markerIndex < 0) return '';
      objectPath = decodeURIComponent(parsed.pathname.slice(markerIndex + marker.length));
    } catch {
      return '';
    }
  }

  if (!objectPath || objectPath.startsWith('/') || objectPath.includes('..')) return '';
  const encodedPath = objectPath.split('/').map(encodeURIComponent).join('/');
  const response = await fetch(`${supabaseUrl}/storage/v1/object/sign/payment-proofs/${encodedPath}`, {
    method: 'POST',
    headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ expiresIn }),
    cache: 'no-store',
  });
  if (!response.ok) return '';
  const result = await response.json();
  return result.signedURL ? `${supabaseUrl}/storage/v1${result.signedURL}` : '';
}

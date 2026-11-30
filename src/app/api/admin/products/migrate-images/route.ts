import { NextRequest, NextResponse } from 'next/server';
import { verifyAdminRequest } from '@/lib/admin-server';
export const dynamic = 'force-dynamic';

const ADMIN_EMAILS = ['admin@exousiaandco.com','exousiaandco@gmail.com','admin@exousia.com'];
const BUCKET = 'product-images-egress';

function decodeDataUrl(value: string) {
  const match = value.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,([\s\S]+)$/);
  if (!match) return null;
  const ext = match[1].split('/')[1].replace('jpeg','jpg').replace(/[^a-z0-9]/gi,'');
  return { mime: match[1], ext, bytes: Buffer.from(match[2], 'base64') };
}

export async function POST(req: NextRequest) {
  const auth = req.headers.get('authorization') || '';
  const token = auth.match(/^Bearer\s+(.+)$/i)?.[1] || '';
  const admin = await verifyAdminRequest(req);
  if (!admin.ok || !token) return NextResponse.json({ error: admin.error || 'Admin login required.' }, { status: 401 });
  const base = (process.env.NEXT_PUBLIC_SUPABASE_URL || '').replace(/\/$/, '');
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '';
  if (!base || !key) return NextResponse.json({ error: 'Supabase configuration missing.' }, { status: 500 });

  const headers = { apikey: key, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };
  const fetchRows = await fetch(`${base}/rest/v1/products?select=id,name,image,gallery_images&limit=250`, { headers, cache: 'no-store' });
  if (!fetchRows.ok) return NextResponse.json({ error: `Could not load products (${fetchRows.status}).` }, { status: 500 });
  const rows: any[] = await fetchRows.json();
  let uploaded = 0, updated = 0, skipped = 0, failed = 0;
  const errors: string[] = [];

  async function migrateOne(dataUrl: string, productId: string, suffix: string): Promise<string> {
    if (!dataUrl?.startsWith('data:image/')) return dataUrl;
    const decoded = decodeDataUrl(dataUrl);
    if (!decoded) throw new Error('Unsupported image data URL');
    const path = `${productId}/${suffix}-${Date.now()}-${Math.random().toString(36).slice(2,8)}.${decoded.ext}`;
    const upload = await fetch(`${base}/storage/v1/object/${BUCKET}/${path}`, {
      method: 'POST', headers: { apikey: key, Authorization: `Bearer ${token}`, 'Content-Type': decoded.mime, 'x-upsert': 'false' }, body: decoded.bytes,
    });
    if (!upload.ok) throw new Error(`Storage upload failed (${upload.status}): ${(await upload.text()).slice(0,180)}`);
    uploaded++;
    return `${base}/storage/v1/object/public/${BUCKET}/${path}`;
  }

  for (const row of rows) {
    let changed = false; const original = { image: row.image, gallery_images: row.gallery_images };
    try {
      if (typeof row.image === 'string' && row.image.startsWith('data:image/')) { row.image = await migrateOne(row.image, String(row.id), 'main'); changed = true; }
      if (Array.isArray(row.gallery_images)) {
        const next = [];
        for (let i=0;i<row.gallery_images.length;i++) next.push(typeof row.gallery_images[i] === 'string' && row.gallery_images[i].startsWith('data:image/') ? await migrateOne(row.gallery_images[i], String(row.id), `gallery-${i}`) : row.gallery_images[i]);
        if (JSON.stringify(next) !== JSON.stringify(row.gallery_images)) { row.gallery_images = next; changed = true; }
      }
      if (changed) {
        const patch = await fetch(`${base}/rest/v1/products?id=eq.${encodeURIComponent(String(row.id))}`, { method: 'PATCH', headers: { ...headers, Prefer: 'return=minimal' }, body: JSON.stringify({ image: row.image, gallery_images: row.gallery_images }) });
        if (!patch.ok) throw new Error(`Database update failed (${patch.status}): ${(await patch.text()).slice(0,180)}`);
        updated++;
      } else skipped++;
    } catch (e: any) { failed++; errors.push(`${row.name || row.id}: ${e?.message || 'migration error'}`); }
  }
  return NextResponse.json({ scanned: rows.length, uploaded, updated, skipped, failed, errors, bucket: BUCKET });
}

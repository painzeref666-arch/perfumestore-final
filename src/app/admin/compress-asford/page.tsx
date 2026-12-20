'use client';

import { useState } from 'react';
import { adminFetch } from '@/lib/admin-client';

type ProductRow = { id: string; name: string; image: string; gallery_images: string[] };
type PreparedRow = ProductRow & { originalBytes: number; compressedBytes: number; changedImages: number };

function estimateDataUrlBytes(value: string) {
  const base64 = value.split(',')[1] || '';
  return Math.floor(base64.length * 3 / 4);
}

function compressDataUrl(dataUrl: string): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!dataUrl.startsWith('data:image/')) return resolve(dataUrl);
    const image = new Image();
    image.onload = () => {
      const maxSide = 1800;
      const scale = Math.min(1, maxSide / Math.max(image.naturalWidth, image.naturalHeight));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
      const context = canvas.getContext('2d');
      if (!context) return reject(new Error('Could not prepare image compression.'));
      context.fillStyle = '#ffffff';
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      const output = canvas.toDataURL('image/jpeg', 0.82);
      resolve(estimateDataUrlBytes(output) < estimateDataUrlBytes(dataUrl) ? output : dataUrl);
    };
    image.onerror = () => reject(new Error('An image could not be decoded for compression.'));
    image.src = dataUrl;
  });
}

export default function CompressAsfordPage() {
  const [busy, setBusy] = useState(false);
  const [prepared, setPrepared] = useState<PreparedRow[]>([]);
  const [originals, setOriginals] = useState<ProductRow[]>([]);
  const [backupSaved, setBackupSaved] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [result, setResult] = useState<any>(null);

  async function prepare() {
    setBusy(true); setError(''); setMessage(''); setPrepared([]); setOriginals([]); setBackupSaved(false); setResult(null);
    try {
      const response = await adminFetch('/api/admin/products/compress-asford');
      const json = await response.json();
      if (!response.ok || json.error) throw new Error(json.error || 'Could not load Asford Red products.');
      const rows: ProductRow[] = json.products || [];
      if (!rows.length) throw new Error('No Asford Red products were found. No changes were made.');
      setOriginals(rows.map((row) => ({ ...row, gallery_images: Array.isArray(row.gallery_images) ? row.gallery_images : [] })));
      const output: PreparedRow[] = [];
      for (const row of rows) {
        const originalImages = [row.image, ...(Array.isArray(row.gallery_images) ? row.gallery_images : [])];
        const compressedImages: string[] = [];
        for (const value of originalImages) compressedImages.push(await compressDataUrl(value || ''));
        const image = compressedImages[0] || row.image;
        const gallery_images = compressedImages.slice(1);
        const originalBytes = originalImages.reduce((sum, value) => sum + (value?.startsWith('data:image/') ? estimateDataUrlBytes(value) : 0), 0);
        const compressedBytes = compressedImages.reduce((sum, value) => sum + (value?.startsWith('data:image/') ? estimateDataUrlBytes(value) : 0), 0);
        const changedImages = originalImages.filter((value, index) => value !== compressedImages[index]).length;
        output.push({ ...row, image, gallery_images, originalBytes, compressedBytes, changedImages });
      }
      setPrepared(output);
      setMessage(`Prepared ${output.length} Asford Red products. Review the estimated savings, then download the backup before applying.`);
    } catch (e: any) { setError(e?.message || 'Preparation failed.'); }
    finally { setBusy(false); }
  }

  function downloadBackup() {
    if (!prepared.length) return;
    const backup = prepared.map((row) => ({
      id: row.id, name: row.name,
      image: originals.find((item) => item.id === row.id)?.image,
      gallery_images: originals.find((item) => item.id === row.id)?.gallery_images || [],
    }));
    const blob = new Blob([JSON.stringify({ createdAt: new Date().toISOString(), scope: 'Asford Red products only', products: backup }, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url; anchor.download = `exousia-asford-red-images-backup-${new Date().toISOString().slice(0,10)}.json`;
    anchor.click(); URL.revokeObjectURL(url); setBackupSaved(true);
  }

  async function apply() {
    if (!backupSaved || !prepared.length) return;
    if (!window.confirm('Apply compressed images to ONLY the five Asford Red product records? A backup has been downloaded.')) return;
    setBusy(true); setError(''); setResult(null);
    try {
      const response = await adminFetch('/api/admin/products/compress-asford', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ backupConfirmed: true, updates: prepared.map(({ id, name, image, gallery_images }) => ({ id, name, image, gallery_images })) }),
      });
      const json = await response.json();
      if (!response.ok || json.error) throw new Error(json.error || 'Image update failed.');
      setResult(json);
      setMessage('Finished. Verify all five product pages and their galleries before doing any further image work.');
    } catch (e: any) { setError(e?.message || 'Update failed.'); }
    finally { setBusy(false); }
  }

  return <main className="mx-auto min-h-screen max-w-4xl space-y-6 px-5 py-10 text-stone-900">
    <header><p className="text-xs font-bold uppercase tracking-[0.25em] text-red-800">Exousia &amp; Co. · Maintenance</p><h1 className="mt-2 text-3xl font-bold">Asford Red image compression</h1><p className="mt-2 text-sm text-stone-600">This tool is restricted to product names beginning with “Asford Red”. It does not change product details, pricing, stock, variants, or product IDs.</p></header>
    <section className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm"><strong>Safety:</strong> Prepare first, download the original-image backup, then apply. No database changes happen during preparation.</section>
    <div className="flex flex-wrap gap-3"><button disabled={busy} onClick={prepare} className="rounded-xl bg-stone-900 px-5 py-3 font-bold text-white disabled:opacity-50">{busy ? 'Working…' : '1. Scan & prepare compression'}</button><button disabled={!prepared.length || busy} onClick={downloadBackup} className="rounded-xl border border-stone-400 px-5 py-3 font-bold disabled:opacity-40">2. Download original backup</button><button disabled={!backupSaved || busy || !prepared.length} onClick={apply} className="rounded-xl bg-red-800 px-5 py-3 font-bold text-white disabled:opacity-40">3. Apply compression</button></div>
    {message && <p className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-900">{message}</p>}{error && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-800">{error}</p>}
    {!!prepared.length && <section className="overflow-x-auto rounded-2xl border border-stone-200"><table className="w-full text-left text-sm"><thead className="bg-stone-100"><tr><th className="p-3">Product</th><th className="p-3">Original</th><th className="p-3">Prepared</th><th className="p-3">Images changed</th></tr></thead><tbody>{prepared.map((row) => <tr key={row.id} className="border-t"><td className="p-3 font-semibold">{row.name}</td><td className="p-3">{(row.originalBytes / 1024).toFixed(1)} KB</td><td className="p-3">{(row.compressedBytes / 1024).toFixed(1)} KB</td><td className="p-3">{row.changedImages}</td></tr>)}</tbody></table></section>}
    {result && <pre className="overflow-auto rounded-xl bg-stone-100 p-4 text-xs">{JSON.stringify(result, null, 2)}</pre>}
  </main>;
}

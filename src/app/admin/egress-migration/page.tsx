'use client';
import { useState } from 'react';
import { adminFetch } from '@/lib/admin-client';

export default function EgressImageMigrationPage() {
  const [busy,setBusy] = useState(false); const [result,setResult] = useState<any>(null); const [error,setError] = useState('');
  async function run() {
    if (!window.confirm('Migrate Base64 product images to Supabase Storage? This updates product image URLs only after successful uploads. Keep a database backup first.')) return;
    setBusy(true); setError(''); setResult(null);
    try { const r=await adminFetch('/api/admin/products/migrate-images',{method:'POST'}); const j=await r.json(); if(!r.ok||j.error) throw new Error(j.error||`Request failed (${r.status})`); setResult(j); }
    catch(e:any){setError(e?.message||'Migration failed.');} finally {setBusy(false);}
  }
  return <main style={{maxWidth:900,margin:'40px auto',padding:24,fontFamily:'sans-serif'}}><h1>Product Image Egress Migration</h1><p>This one-time tool copies Base64 product images and gallery images to Supabase Storage, then updates product rows. It does not delete the original database content unless the row update succeeds.</p><p><strong>Before running:</strong> make a Supabase database backup and run the supplied SQL setup for the bucket and policies.</p><button disabled={busy} onClick={run} style={{padding:'12px 18px',cursor:'pointer'}}>{busy?'Migration running…':'Start image migration'}</button>{error&&<p style={{color:'crimson'}}>{error}</p>}{result&&<section style={{marginTop:24}}><h2>Result</h2><pre style={{whiteSpace:'pre-wrap'}}>{JSON.stringify(result,null,2)}</pre><p>Review any errors. A failed row remains unchanged in the database, though some Storage uploads may be orphaned.</p></section>}</main>;
}

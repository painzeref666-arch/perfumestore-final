'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useProducts } from '@/context/ProductContext';
import { getLowestVariantPrice } from '@/context/ProductContext';
import type { ManagedProduct } from '@/context/ProductContext';
import { supabase } from '@/lib/supabase';

type AgentId = 'scent' | 'events' | 'orders' | 'social';
type AgentState = 'ready' | 'working' | 'done' | 'needs-setup';
type Agent = { id: AgentId; name: string; role: string; face: string; color: string; task: string; state: AgentState; output: string; lastRun: string };
type SocialPost = { id: string; task: string; caption: string; platforms: string[]; product_name?: string | null; media_url?: string | null; tiktok_privacy?: string | null; status: string; scheduled_at?: string | null; approved_at?: string | null; platform_results?: Record<string, any> | null; last_error?: string | null; created_at: string };
type AgentRun = { id: string; agent_id: string; task: string; output: string; created_at: string };
type SetupStatus = { ai: boolean; publisher: boolean; facebook: boolean; instagram: boolean; tiktok: boolean };

const admins = ['admin@exousiaandco.com', 'exousiaandco@gmail.com', 'admin@exousia.com'];
const seedAgents: Agent[] = [
  { id: 'scent', name: 'Mika', role: 'Scent Consultant', face: '✦', color: '#9b2933', task: 'Review the live product catalog and suggest top picks.', state: 'ready', output: '', lastRun: 'Ready for a task' },
  { id: 'events', name: 'Bea', role: 'Event Coordinator', face: '✉', color: '#bd8068', task: 'Check new Event Scents inquiries and flag follow-ups.', state: 'ready', output: '', lastRun: 'Ready for a task' },
  { id: 'orders', name: 'Nico', role: 'Order Support', face: '▣', color: '#8d6f36', task: 'Summarize orders that may need staff attention.', state: 'ready', output: '', lastRun: 'Ready for a task' },
  { id: 'social', name: 'Luna', role: 'Social Studio', face: '✎', color: '#657965', task: 'Write a fresh platform-ready draft grounded in the selected product facts.', state: 'ready', output: '', lastRun: 'Ready for a task' },
];

function displayDate(value?: string | null) { return value ? new Date(value).toLocaleString() : 'Not scheduled'; }
function previewMediaUrl(path?: string | null) {
  if (!path) return '';
  if (/^https:\/\//i.test(path)) return path;
  if (/^http:\/\//i.test(path)) return '';
  if (typeof window === 'undefined') return path;
  return `${window.location.origin}${path.startsWith('/') ? '' : '/'}${path}`;
}

export default function AIOfficePage() {
  const { activeProducts, usingSupabase } = useProducts();
  const [authorized, setAuthorized] = useState(false);
  const [checking, setChecking] = useState(true);
  const [setupError, setSetupError] = useState('');
  const [agents, setAgents] = useState(seedAgents);
  const [activity, setActivity] = useState<string[]>(['Office opened. Agents are standing by.']);
  const [socialTask, setSocialTask] = useState('Write a warm Filipino-English launch post. Keep it short, focus on the product, and include a simple call to action.');
  const [selectedProductId, setSelectedProductId] = useState('');
  const [selectedPlatforms, setSelectedPlatforms] = useState<string[]>(['facebook', 'instagram', 'tiktok']);
  const [socialPosts, setSocialPosts] = useState<SocialPost[]>([]);
  const [agentRuns, setAgentRuns] = useState<AgentRun[]>([]);
  const [socialQueueMessage, setSocialQueueMessage] = useState('');
  const [scheduleInputs, setScheduleInputs] = useState<Record<string, string>>({});
  const [privacyInputs, setPrivacyInputs] = useState<Record<string, string>>({});
  const [tiktokPrivacyOptions, setTiktokPrivacyOptions] = useState<string[]>([]);
  const [tiktokUsername, setTiktokUsername] = useState('');
  const [tiktokConnectMessage, setTiktokConnectMessage] = useState('');
  const [tiktokConnecting, setTiktokConnecting] = useState(false);
  const [setupStatus, setSetupStatus] = useState<SetupStatus | null>(null);
  const [copyLabel, setCopyLabel] = useState('');
  const workingCount = agents.filter((agent) => agent.state === 'working').length;
  const catalog = useMemo(() => activeProducts.filter((product) => product.active !== false), [activeProducts]);
  const selectedProduct = catalog.find((product) => product.id === selectedProductId) || catalog[0];

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        if (!supabase) throw new Error('Staff sign-in is not configured. Connect the store authentication to use this private dashboard.');
        const { data } = await supabase.auth.getUser();
        const email = data.user?.email?.trim().toLowerCase() || '';
        if (!data.user || !admins.includes(email)) throw new Error('Admin access required. Please sign in through the admin dashboard.');
        if (alive) setAuthorized(true);
      } catch (error: any) {
        if (alive) setSetupError(error?.message || 'Unable to confirm admin access.');
      } finally {
        if (alive) setChecking(false);
      }
    })();
    return () => { alive = false; };
  }, []);

  useEffect(() => {
    if (!authorized || !supabase) return;
    let alive = true;
    (async () => {
      const [{ data, error }, { data: runs, error: runsError }] = await Promise.all([
        supabase.from('social_posts').select('*').order('created_at', { ascending: false }).limit(30),
        supabase.from('ai_agent_runs').select('id,agent_id,task,output,created_at').order('created_at', { ascending: false }).limit(20),
      ]);
      if (!alive) return;
      if (error) setSocialQueueMessage(`Run supabase/social_publishing_upgrade.sql to enable the saved posting queue. (${error.message})`);
      else { setSocialPosts((data || []) as SocialPost[]); setSocialQueueMessage(''); }
      if (!runsError) setAgentRuns((runs || []) as AgentRun[]);
      const { data: session } = await supabase.auth.getSession();
      if (session.session?.access_token) {
        const setupResponse = await fetch('/api/admin/ai-office/setup', { headers: { Authorization: `Bearer ${session.session.access_token}` }, cache: 'no-store' });
        const setupData = await setupResponse.json().catch(() => null);
        if (alive && setupResponse.ok && setupData) setSetupStatus(setupData as SetupStatus);
      }
      if (selectedPlatforms.includes('tiktok')) {
        if (session.session?.access_token) {
          const creatorResponse = await fetch('/api/admin/ai-office/tiktok-creator', { headers: { Authorization: `Bearer ${session.session.access_token}` }, cache: 'no-store' });
          const creatorData = await creatorResponse.json().catch(() => ({}));
          if (!alive) return;
          if (creatorResponse.ok) { setTiktokPrivacyOptions(creatorData.privacyOptions || []); setTiktokUsername(creatorData.username || ''); setTiktokConnectMessage(''); }
          else setTiktokConnectMessage(creatorData.error || 'Connect TikTok developer access before scheduling to TikTok.');
        }
      }
    })();
    return () => { alive = false; };
  }, [authorized]);

  function patchAgent(id: AgentId, changes: Partial<Agent>) {
    setAgents((current) => current.map((agent) => agent.id === id ? { ...agent, ...changes } : agent));
  }

  function log(message: string) {
    const stamp = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    setActivity((current) => [`${stamp} · ${message}`, ...current].slice(0, 8));
  }

  async function tokenOrThrow() {
    const { data } = await supabase!.auth.getSession();
    if (!data.session?.access_token) throw new Error('Admin session expired. Sign in again to continue.');
    return data.session.access_token;
  }

  async function connectTikTok() {
    setTiktokConnecting(true);
    setTiktokConnectMessage('Opening TikTok authorization…');
    try {
      const token = await tokenOrThrow();
      const response = await fetch('/api/admin/ai-office/tiktok-oauth/start', { method: 'POST', headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.authorizeUrl) throw new Error(data.error || 'Could not start TikTok authorization.');
      window.location.assign(data.authorizeUrl);
    } catch (error: any) {
      setTiktokConnectMessage(error?.message || 'Could not connect TikTok.');
      setTiktokConnecting(false);
    }
  }

  async function runAgent(id: AgentId) {
    const agent = agents.find((item) => item.id === id);
    if (!agent || agent.state === 'working') return;
    patchAgent(id, { state: 'working', output: '', lastRun: 'Working now…' });
    log(`${agent.name} started: ${agent.role.toLowerCase()}.`);
    try {
      let result = '';
      const token = await tokenOrThrow();
      if (id === 'social') {
        const product = catalog.find((item) => item.id === selectedProductId) || catalog[0];
        if (!product) throw new Error('No active products are available to feature.');
        if (!socialTask.trim()) throw new Error('Describe the social post you want Luna to create.');
        if (!selectedPlatforms.length) throw new Error('Choose at least one social platform.');
        const token = await tokenOrThrow();
        const response = await fetch('/api/admin/ai-office/generate-social', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify({
            task: socialTask,
            platforms: selectedPlatforms,
            product: {
              name: product.name,
              category: product.category,
              family: product.family,
              description: product.description,
              price: getLowestVariantPrice(product) || product.price,
              stock: product.stock,
              url: `${window.location.origin}/products/${product.id}`,
            },
          }),
        });
        const generated = await response.json().catch(() => ({}));
        if (!response.ok || !generated.caption) throw new Error(generated.error || 'AI draft generation failed.');
        const { data: saved, error: saveError } = await supabase!.from('social_posts').insert({
          task: socialTask.trim(),
          caption: generated.caption,
          platforms: selectedPlatforms,
          product_name: product.name,
          media_url: product.image || null,
          status: 'draft',
        }).select('*').single();
        if (saveError) throw new Error(`AI made a draft, but it could not be saved. Run the social publishing database setup. ${saveError.message}`);
        setSocialPosts((current) => [saved as SocialPost, ...current].slice(0, 30));
        result = `Fresh AI draft saved for ${selectedPlatforms.join(', ')}. Review it in the Social Publishing Queue below before approving a schedule.\n\n${generated.caption}`;
      } else {
        let context: Record<string, unknown> = {};
        if (id === 'scent') {
          if (!catalog.length) throw new Error('No active products are available in the catalog.');
          context = { products: [...catalog].sort((a, b) => Number(b.rating || 0) - Number(a.rating || 0)).slice(0, 20).map((product: ManagedProduct) => ({ name: product.name, category: product.category, family: product.family, rating: Number(product.rating || 0), price_from: getLowestVariantPrice(product) || product.price, stock: product.stock, notes: Array.isArray(product.notes) ? product.notes.slice(0, 8) : [], description: String(product.description || '').slice(0, 220) })) };
        } else if (id === 'events') {
          const response = await fetch('/api/admin/event-scents', { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' });
          if (!response.ok) throw new Error('Could not read event inquiries. Check the booking database connection.');
          const rows = await response.json();
          if (!Array.isArray(rows)) throw new Error('The booking service returned an unexpected response.');
          context = { total_inquiries: rows.length, inquiries: rows.slice(0, 40).map((row) => ({ event_type: row.event_type, event_date: row.event_date, guest_count: row.guest_count, status: row.status, created_at: row.created_at })) };
        } else {
          const response = await fetch('/api/admin/orders?limit=100', { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' });
          if (!response.ok) throw new Error('Could not read order data. Check the orders database connection.');
          const payload = await response.json();
          const rows = Array.isArray(payload) ? payload : Array.isArray(payload.data) ? payload.data : [];
          context = { total_orders_loaded: rows.length, orders: rows.slice(0, 80).map((row: any) => ({ order_id: String(row.tracking_code || row.id || '').slice(0, 40), created_at: row.created_at, order_status: row.order_status || row.status, payment_status: row.payment_status, total: Number(row.total || row.subtotal || 0), item_names: Array.isArray(row.items) ? row.items.slice(0, 8).map((item: any) => String(item.name || item.product_name || item.title || 'Item').slice(0, 80)) : [] })) };
        }
        const response = await fetch('/api/admin/ai-office/run-agent', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify({ agent: id, task: agent.task, context }) });
        const generated = await response.json().catch(() => ({}));
        if (!response.ok || !generated.output) throw new Error(generated.error || 'AI task failed.');
        result = generated.output;
        const { data: history, error: historyError } = await supabase!.from('ai_agent_runs').insert({ agent_id: id, task: agent.task, output: result, source_summary: context }).select('*').single();
        if (historyError) throw new Error(`AI completed the task, but history could not be saved. Run the AI Office database migration. ${historyError.message}`);
        setAgentRuns((current) => [history as AgentRun, ...current].slice(0, 30));
      }
      patchAgent(id, { state: 'done', output: result, lastRun: `Finished at ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` });
      log(`${agent.name} completed the task.`);
    } catch (error: any) {
      patchAgent(id, { state: 'needs-setup', output: error?.message || 'Task could not be completed.', lastRun: 'Needs attention' });
      log(`${agent.name} needs attention.`);
    }
  }

  async function copyOutput(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopyLabel('Copied');
      window.setTimeout(() => setCopyLabel(''), 1600);
    } catch { setCopyLabel('Copy unavailable'); }
  }

  async function updateSocialPost(id: string, changes: Partial<SocialPost>, successMessage: string) {
    if (!supabase) return;
    setSocialQueueMessage('Saving…');
    const { data, error } = await supabase.from('social_posts').update({ ...changes, updated_at: new Date().toISOString() }).eq('id', id).select('*').single();
    if (error) { setSocialQueueMessage(error.message); return; }
    setSocialPosts((current) => current.map((post) => post.id === id ? data as SocialPost : post));
    setSocialQueueMessage(successMessage);
  }

  async function refreshSavedWork() {
    if (!supabase) return;
    setSocialQueueMessage('Refreshing saved work…');
    const [{ data: posts, error: postsError }, { data: runs, error: runsError }] = await Promise.all([
      supabase.from('social_posts').select('*').order('created_at', { ascending: false }).limit(30),
      supabase.from('ai_agent_runs').select('id,agent_id,task,output,created_at').order('created_at', { ascending: false }).limit(20),
    ]);
    if (postsError) { setSocialQueueMessage(postsError.message); return; }
    setSocialPosts((posts || []) as SocialPost[]);
    if (!runsError) setAgentRuns((runs || []) as AgentRun[]);
    setSocialQueueMessage('Saved work refreshed.');
  }

  function scheduleValue(post: SocialPost) {
    const value = scheduleInputs[post.id];
    if (value) return value;
    if (!post.scheduled_at) return '';
    const date = new Date(post.scheduled_at);
    date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
    return date.toISOString().slice(0, 16);
  }

  function minimumScheduleValue() {
    const date = new Date(Date.now() + 60000);
    date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
    return date.toISOString().slice(0, 16);
  }

  async function approveSocialPost(post: SocialPost) {
    const value = scheduleInputs[post.id];
    const date = value ? new Date(value) : null;
    if (!date || Number.isNaN(date.getTime()) || date.getTime() <= Date.now()) { setSocialQueueMessage('Choose a future date and time before approving this post.'); return; }
    if (!setupStatus?.publisher) { setSocialQueueMessage('Scheduled publishing is not configured yet. Add the server publisher environment variables and GitHub Actions secret first.'); return; }
    const missingChannels = post.platforms.filter((platform) => !setupStatus[platform as keyof SetupStatus]);
    if (missingChannels.length) { setSocialQueueMessage(`Connect ${missingChannels.join(', ')} before scheduling this post.`); return; }
    const privacy = privacyInputs[post.id] || post.tiktok_privacy || '';
    if (post.platforms.some((platform) => platform === 'instagram' || platform === 'tiktok') && !previewMediaUrl(post.media_url)) { setSocialQueueMessage('Add a public HTTPS product image before scheduling to Instagram or TikTok.'); return; }
    if (post.platforms.includes('tiktok') && !tiktokPrivacyOptions.includes(privacy)) { setSocialQueueMessage('Choose one of the current TikTok privacy options before approving this post.'); return; }
    await updateSocialPost(post.id, { caption: post.caption, status: 'scheduled', scheduled_at: date.toISOString(), approved_at: new Date().toISOString(), tiktok_privacy: privacy || null, last_error: null }, 'Approved. The publisher will send this post at its scheduled time.');
  }

  if (checking) return <main className="min-h-screen bg-[#170e10] p-8 text-[#f6ede6]">Checking staff access…</main>;
  if (!authorized) return <main className="min-h-screen bg-[#170e10] px-5 py-16 text-[#f6ede6]"><div className="mx-auto max-w-xl rounded-3xl border border-white/10 bg-white/[.04] p-8"><p className="text-xs font-bold uppercase tracking-[.3em] text-[#d4b27e]">Private · Exousia &amp; Co.</p><h1 className="mt-4 font-serif text-4xl">AI Office</h1><p className="mt-4 text-white/70">{setupError}</p><div className="mt-7 flex flex-wrap gap-3"><Link href="/admin" className="rounded-full bg-[#8A0303] px-5 py-3 font-semibold text-white">Go to admin sign in</Link><Link href="/" className="rounded-full border border-white/20 px-5 py-3 font-semibold text-white">Back to store</Link></div></div></main>;

  return <main className="min-h-screen overflow-hidden bg-[#170e10] px-4 py-6 text-[#f6ede6] md:px-8 md:py-10">
    <div className="mx-auto max-w-7xl">
      <div className="flex flex-col gap-5 border-b border-white/10 pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div><Link href="/admin" className="text-sm font-medium text-[#d4b27e] hover:text-white">← Admin dashboard</Link><p className="mt-7 text-[11px] font-bold uppercase tracking-[.36em] text-[#d4b27e]">Exousia &amp; Co. · Private workspace</p><h1 className="mt-2 font-serif text-4xl md:text-6xl">The AI Office</h1><p className="mt-3 max-w-2xl text-sm leading-6 text-white/60">Meet your team. Assign a task, watch a bot work, and review what it returns.</p></div>
        <Link href="/admin/marketing" className="inline-flex w-fit items-center rounded-full border border-[#d4b27e]/30 px-5 py-3 text-sm font-semibold text-[#f6ede6] hover:bg-white/5">Open marketing tools →</Link>
      </div>

      <div className="mt-6 flex flex-wrap items-center gap-3 rounded-2xl border border-[#d4b27e]/20 bg-[#26181a] px-4 py-3 text-xs">
        <span className="inline-flex items-center gap-2 rounded-full bg-[#d4b27e]/10 px-3 py-2 font-semibold text-[#e6c990]"><span className="h-2 w-2 rounded-full bg-[#d4b27e]"/>AI drafts · human approval</span>
        <span className="text-white/60">Social drafts use your catalog and are saved for review. Approved posts publish only when social accounts and the scheduled publisher are configured.</span>
        <span className="ml-auto text-white/45">Catalog: {usingSupabase ? 'connected' : 'demo data'}</span>
      </div>

      <section className="mt-4 flex flex-wrap gap-2" aria-label="AI and social connection status">
        {([['AI model', setupStatus?.ai], ['Publisher', setupStatus?.publisher], ['Facebook', setupStatus?.facebook], ['Instagram', setupStatus?.instagram], ['TikTok', setupStatus?.tiktok]] as Array<[string, boolean | undefined]>).map(([label, ready]) => <span key={label} className={`rounded-full border px-3 py-1.5 text-[10px] font-semibold ${ready ? 'border-emerald-300/15 bg-emerald-300/10 text-emerald-200' : 'border-white/10 bg-white/[.03] text-white/40'}`}>{label}: {ready ? 'configured' : 'setup needed'}</span>)}
      </section>

      <section className="mt-6 grid gap-3 sm:grid-cols-3" aria-label="Office overview">
        {[['AI roles', '04'], ['Working now', String(workingCount).padStart(2, '0')], ['Social channels', '03']].map(([label, value]) => <div key={label} className="rounded-2xl border border-white/10 bg-white/[.035] px-5 py-4"><p className="text-xs uppercase tracking-[.2em] text-white/45">{label}</p><p className="mt-1 font-serif text-3xl">{value}</p></div>)}
      </section>

      <div className="mt-8 grid gap-8 lg:grid-cols-[minmax(0,1.6fr)_minmax(290px,.8fr)]">
        <section aria-labelledby="team-title">
          <div className="mb-4 flex items-end justify-between"><div><p className="text-xs font-semibold uppercase tracking-[.25em] text-[#d4b27e]">The team</p><h2 id="team-title" className="mt-1 font-serif text-3xl">Your agents at work</h2></div><span className="text-xs text-white/45">Select a task to get started</span></div>
          <div className="grid gap-4 md:grid-cols-2">
            {agents.map((agent) => <article key={agent.id} className={`relative overflow-hidden rounded-3xl border bg-[#241719] transition ${agent.state === 'working' ? 'border-[#d4b27e]/70 shadow-lg shadow-[#d4b27e]/10' : 'border-white/10'}`}>
              <div className="absolute inset-x-0 top-0 h-1" style={{ backgroundColor: agent.color }}/>
              <div className="flex items-start gap-4 p-5">
                <div className={`relative grid h-16 w-16 shrink-0 place-items-center rounded-2xl text-2xl shadow-inner ${agent.state === 'working' ? 'animate-pulse' : ''}`} style={{ background: `linear-gradient(145deg, ${agent.color}, #422226)` }}>
                  <span aria-hidden="true">{agent.face}</span><span className={`absolute -bottom-1 -right-1 h-3.5 w-3.5 rounded-full border-2 border-[#241719] ${agent.state === 'working' ? 'bg-[#d4b27e]' : agent.state === 'needs-setup' ? 'bg-rose-400' : 'bg-emerald-400'}`}/>
                </div>
                <div className="min-w-0 flex-1"><div className="flex flex-wrap items-center justify-between gap-2"><div><h3 className="font-serif text-xl">{agent.name}</h3><p className="text-xs text-[#d4b27e]">{agent.role}</p></div><span className={`rounded-full px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider ${agent.state === 'working' ? 'bg-[#d4b27e]/15 text-[#e6c990]' : agent.state === 'needs-setup' ? 'bg-rose-400/10 text-rose-200' : agent.state === 'done' ? 'bg-emerald-400/10 text-emerald-200' : 'bg-white/5 text-white/55'}`}>{agent.state === 'needs-setup' ? 'Needs attention' : agent.state}</span></div>
                  {agent.id !== 'social' ? <label className="mt-3 block text-xs font-semibold text-white/55" htmlFor={`task-${agent.id}`}>Assigned task<textarea id={`task-${agent.id}`} value={agent.task} onChange={(event) => patchAgent(agent.id, { task: event.target.value })} maxLength={1200} rows={3} className="mt-1.5 w-full rounded-xl border border-white/10 bg-[#170e10] px-3 py-2 text-sm font-normal leading-5 text-white/80 focus:border-[#d4b27e]/60 focus:outline-none" /></label> : <p className="mt-3 text-sm leading-5 text-white/65">{agent.task}</p>}<p className="mt-2 text-[11px] text-white/35">{agent.lastRun}</p>
                </div>
              </div>
              {agent.id === 'social' && <div className="mx-5 mb-4 space-y-3 rounded-2xl border border-[#d4b27e]/15 bg-black/20 p-4">
                <label className="block text-xs font-semibold text-white/65" htmlFor="social-task">What should Luna create?</label>
                <textarea id="social-task" value={socialTask} onChange={(event) => setSocialTask(event.target.value)} maxLength={1200} rows={3} className="w-full rounded-xl border border-white/10 bg-[#170e10] px-3 py-2.5 text-sm text-white placeholder:text-white/35 focus:border-[#d4b27e]/60 focus:outline-none" placeholder="Describe the post, audience, tone, or promotion…" />
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="text-xs font-semibold text-white/60">Product context
                    <select value={selectedProduct?.id || ''} onChange={(event) => setSelectedProductId(event.target.value)} className="mt-1.5 w-full rounded-xl border border-white/10 bg-[#170e10] px-3 py-2.5 text-sm text-white">
                      {catalog.map((product) => <option key={product.id} value={product.id}>{product.name}</option>)}
                    </select>
                  </label>
                  <fieldset><legend className="mb-1.5 text-xs font-semibold text-white/60">Platforms</legend><div className="flex flex-wrap gap-2">{['facebook', 'instagram', 'tiktok'].map((platform) => <label key={platform} className="inline-flex items-center gap-1.5 rounded-full border border-white/10 px-3 py-2 text-xs capitalize text-white/75"><input type="checkbox" checked={selectedPlatforms.includes(platform)} onChange={(event) => setSelectedPlatforms((current) => event.target.checked ? [...current, platform] : current.filter((item) => item !== platform))} />{platform}</label>)}</div></fieldset>
                </div>
                {selectedPlatforms.includes('tiktok') && <div className="flex flex-wrap items-center gap-3"><p className="text-[11px] leading-5 text-white/45">{tiktokConnectMessage || (tiktokUsername ? `TikTok connected as @${tiktokUsername}. Choose a privacy option when approving each post.` : 'TikTok needs account authorization before publishing.')}</p><button type="button" onClick={connectTikTok} disabled={tiktokConnecting} className="rounded-full border border-[#d4b27e]/30 px-3 py-1.5 text-xs font-semibold text-[#e6c990] hover:bg-white/5 disabled:opacity-50">{tiktokConnecting ? 'Connecting…' : tiktokUsername ? 'Reconnect TikTok' : 'Connect TikTok'}</button></div>}
                <p className="text-[11px] leading-5 text-white/40">Requires OPENAI_API_KEY in the Vercel server environment. Luna saves each generated caption as a reviewable draft.</p>
              </div>}
              {agent.output && <div className="mx-5 mb-4 rounded-2xl border border-white/10 bg-black/20 p-4"><p className="whitespace-pre-wrap text-sm leading-6 text-white/80">{agent.output}</p>{agent.id === 'social' && agent.state === 'done' && <button type="button" onClick={() => copyOutput(agent.output)} className="mt-3 rounded-full border border-[#d4b27e]/30 px-3 py-1.5 text-xs font-semibold text-[#e6c990] hover:bg-white/5">{copyLabel || 'Copy draft'}</button>}</div>}
              <div className="flex items-center justify-between border-t border-white/[.07] px-5 py-3"><span className="text-[10px] uppercase tracking-[.18em] text-white/35">Desk · {agent.id === 'social' ? 'Studio' : agent.id === 'events' ? 'Events' : agent.id === 'orders' ? 'Care' : 'Beauty'}</span><button type="button" disabled={agent.state === 'working'} onClick={() => runAgent(agent.id)} className="rounded-full bg-[#8A0303] px-4 py-2 text-xs font-bold text-white transition hover:bg-[#a20a10] disabled:cursor-wait disabled:opacity-50">{agent.state === 'working' ? 'Working…' : agent.state === 'done' ? 'Run again' : 'Assign task'}</button></div>
            </article>)}
          </div>
        </section>

        <aside className="space-y-5">
          <section className="rounded-3xl border border-white/10 bg-[#241719] p-5">
            <p className="text-xs font-semibold uppercase tracking-[.25em] text-[#d4b27e]">Live activity</p><h2 className="mt-1 font-serif text-2xl">Office log</h2>
            <ul className="mt-4 space-y-3">{activity.map((item, index) => <li key={`${item}-${index}`} className="flex gap-3 text-sm leading-5 text-white/65"><span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#d4b27e]"/><span>{item}</span></li>)}</ul>
          </section>
          <section className="rounded-3xl border border-white/10 bg-[#241719] p-5">
            <p className="text-xs font-semibold uppercase tracking-[.25em] text-[#d4b27e]">Saved work</p><h2 className="mt-1 font-serif text-2xl">Recent agent results</h2>
            <div className="mt-4 space-y-3">{agentRuns.slice(0, 6).map((run) => <article key={run.id} className="rounded-2xl bg-black/20 p-3"><p className="text-[10px] font-bold uppercase tracking-wider text-[#d4b27e]">{run.agent_id} · {displayDate(run.created_at)}</p><p className="mt-1 line-clamp-2 text-xs text-white/55">Task: {run.task}</p><p className="mt-2 line-clamp-4 whitespace-pre-wrap text-sm leading-5 text-white/75">{run.output}</p></article>)}{agentRuns.length === 0 && <p className="text-sm text-white/45">Completed work will be saved here.</p>}</div>
          </section>
          <section className="rounded-3xl border border-[#d4b27e]/20 bg-[#d4b27e]/[.06] p-5"><p className="text-xs font-semibold uppercase tracking-[.25em] text-[#d4b27e]">Posting safety</p><p className="mt-3 text-sm leading-6 text-white/65">Luna creates a new AI caption from the selected product and your instructions. Every caption is saved as a draft. You review it, edit it, and choose a future posting time before the publisher sends it to your selected channels.</p><p className="mt-3 text-xs leading-5 text-white/40">Automatic publishing needs the database setup plus approved Meta/TikTok developer access. The social tokens stay server-side.</p></section>
          <Link href="/admin/event-scents" className="flex items-center justify-between rounded-2xl border border-white/10 bg-white/[.035] px-5 py-4 text-sm font-semibold text-white/80 hover:bg-white/[.07]">Review Event Scents inquiries <span aria-hidden="true">→</span></Link>
          <Link href="/admin/analytics" className="flex items-center justify-between rounded-2xl border border-white/10 bg-white/[.035] px-5 py-4 text-sm font-semibold text-white/80 hover:bg-white/[.07]">Open store analytics <span aria-hidden="true">→</span></Link>
        </aside>
      </div>

      <section className="mt-9" aria-labelledby="social-queue-title">
        <div className="flex flex-col gap-2 border-b border-white/10 pb-4 sm:flex-row sm:items-end sm:justify-between"><div><p className="text-xs font-semibold uppercase tracking-[.25em] text-[#d4b27e]">Review before publishing</p><h2 id="social-queue-title" className="mt-1 font-serif text-3xl">Social Publishing Queue</h2></div><div className="flex items-center gap-3"><p className="text-xs text-white/45">{socialPosts.length} saved {socialPosts.length === 1 ? 'post' : 'posts'}</p><button type="button" onClick={refreshSavedWork} className="rounded-full border border-white/15 px-4 py-2 text-xs font-semibold text-white/65 hover:bg-white/5">Refresh queue</button></div></div>
        {socialQueueMessage && <p role="status" className="mt-4 rounded-xl border border-[#d4b27e]/15 bg-[#26181a] px-4 py-3 text-xs text-white/65">{socialQueueMessage}</p>}
        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          {socialPosts.map((post) => <article key={post.id} className="rounded-3xl border border-white/10 bg-[#241719] p-5">
            <div className="flex flex-wrap items-center justify-between gap-2"><div className="flex flex-wrap gap-2">{post.platforms.map((platform) => <span key={platform} className="rounded-full bg-white/5 px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-white/65">{platform}</span>)}</div><span className={`rounded-full px-3 py-1 text-[10px] font-bold uppercase tracking-wider ${post.status === 'published' ? 'bg-emerald-400/10 text-emerald-200' : post.status === 'failed' || post.status === 'partial' ? 'bg-rose-400/10 text-rose-200' : 'bg-[#d4b27e]/10 text-[#e6c990]'}`}>{post.status}</span></div>
            <p className="mt-3 text-xs text-white/45">{post.product_name ? `Product: ${post.product_name} · ` : ''}{post.status === 'scheduled' ? `Posts at ${displayDate(post.scheduled_at)}` : `Created ${displayDate(post.created_at)}`}</p>
            {post.media_url && <div className="mt-3 overflow-hidden rounded-xl border border-white/10 bg-black/20"><img src={previewMediaUrl(post.media_url)} alt={post.product_name ? `${post.product_name} post image` : 'Social post image'} className="max-h-64 w-full object-contain" loading="lazy" /></div>}
            {post.status === 'scheduled' && post.tiktok_privacy && <p className="mt-1 text-[11px] text-white/40">TikTok audience: {post.tiktok_privacy.replaceAll('_', ' ').toLowerCase()}</p>}
            <textarea aria-label="Social caption" value={post.caption} disabled={post.status !== 'draft'} onChange={(event) => setSocialPosts((current) => current.map((item) => item.id === post.id ? { ...item, caption: event.target.value } : item))} rows={5} className="mt-3 w-full resize-y rounded-2xl border border-white/10 bg-[#170e10] px-4 py-3 text-sm leading-6 text-white/85 disabled:opacity-80" />
            {post.last_error && <p className="mt-3 rounded-xl bg-rose-400/10 p-3 text-xs leading-5 text-rose-200">{post.last_error}</p>}
            {post.platform_results && Object.keys(post.platform_results).length > 0 && <div className="mt-3 flex flex-wrap gap-2">{Object.entries(post.platform_results).map(([platform, result]) => <span key={platform} className="rounded-lg bg-white/5 px-2.5 py-1.5 text-[10px] text-white/55">{platform}: {result.status || 'pending'}{result.error ? ` · ${result.error}` : ''}</span>)}</div>}
            {post.status === 'draft' && post.platforms.includes('tiktok') && <label className="mt-4 block max-w-sm text-xs font-semibold text-white/60">TikTok audience — choose for this post<select value={privacyInputs[post.id] || post.tiktok_privacy || ''} onChange={(event) => setPrivacyInputs((current) => ({ ...current, [post.id]: event.target.value }))} className="mt-1.5 w-full rounded-xl border border-white/10 bg-[#170e10] px-3 py-2.5 text-sm text-white"><option value="">Choose TikTok audience</option>{tiktokPrivacyOptions.map((option) => <option key={option} value={option}>{option.replaceAll('_', ' ').toLowerCase()}</option>)}</select>{tiktokPrivacyOptions.length === 0 && <span className="mt-1 block font-normal text-rose-200/70">{tiktokConnectMessage || 'Connect TikTok before scheduling this post.'}</span>}</label>}
            {post.status === 'draft' && <div className="mt-4 grid gap-3 sm:grid-cols-[1fr_auto_auto] sm:items-end">
              <label className="text-xs font-semibold text-white/60">Approve &amp; schedule (local time)<input type="datetime-local" min={minimumScheduleValue()} value={scheduleValue(post)} onChange={(event) => setScheduleInputs((current) => ({ ...current, [post.id]: event.target.value }))} className="mt-1.5 w-full rounded-xl border border-white/10 bg-[#170e10] px-3 py-2.5 text-sm text-white" /></label>
              <button type="button" onClick={() => updateSocialPost(post.id, { caption: post.caption }, 'Draft saved.')} className="rounded-full border border-white/15 px-4 py-2.5 text-xs font-semibold text-white/75 hover:bg-white/5">Save edits</button>
              <button type="button" onClick={() => approveSocialPost(post)} className="rounded-full bg-[#8A0303] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#a20a10]">Approve &amp; schedule</button>
            </div>}
            {post.status === 'scheduled' && <button type="button" onClick={() => updateSocialPost(post.id, { status: 'draft', scheduled_at: null, approved_at: null }, 'Schedule cancelled. The post is back in drafts.')} className="mt-4 rounded-full border border-white/15 px-4 py-2.5 text-xs font-semibold text-white/65 hover:bg-white/5">Cancel schedule</button>}
          </article>)}
          {socialPosts.length === 0 && <p className="rounded-2xl border border-dashed border-white/15 p-6 text-sm text-white/45 lg:col-span-2">New AI social drafts will appear here after you assign Luna a task.</p>}
        </div>
      </section>
      <footer className="mt-10 border-t border-white/10 pt-5 text-xs text-white/35"><Link href="/" className="hover:text-white/70">← Return to store</Link><span className="ml-3">Private staff workspace · AI output preview</span></footer>
    </div>
  </main>;
}

import { NextRequest, NextResponse } from 'next/server';
import { getTikTokAccessToken } from '@/lib/tiktok-oauth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

type SocialPost = {
  id: string;
  caption: string;
  platforms: string[];
  product_name?: string | null;
  media_url?: string | null;
  tiktok_privacy?: string | null;
  platform_results?: Record<string, any> | null;
  created_at?: string;
};

const supabaseUrl = () => (process.env.NEXT_PUBLIC_SUPABASE_URL || '').replace(/\/$/, '');
const serviceKey = () => process.env.SUPABASE_SERVICE_ROLE_KEY || '';

async function serviceRequest(path: string, init?: RequestInit) {
  const key = serviceKey();
  const response = await fetch(`${supabaseUrl()}/rest/v1/${path}`, {
    ...init,
    cache: 'no-store',
    headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', ...(init?.headers || {}) },
  });
  const text = await response.text();
  let data: any = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  if (!response.ok) throw new Error(data?.message || data?.error || `Supabase returned ${response.status}.`);
  return data;
}

function absoluteMediaUrl(path?: string | null) {
  if (!path) return '';
  if (/^https:\/\//i.test(path)) return path;
  if (/^http:\/\//i.test(path)) return '';
  const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL || '').replace(/\/$/, '');
  if (!siteUrl) return '';
  return `${siteUrl}${path.startsWith('/') ? '' : '/'}${path}`;
}

async function publishFacebook(post: SocialPost, imageUrl: string) {
  const pageId = process.env.META_PAGE_ID;
  const token = process.env.META_PAGE_ACCESS_TOKEN;
  if (!pageId || !token) throw new Error('Facebook is not connected. Configure META_PAGE_ID and META_PAGE_ACCESS_TOKEN.');
  const version = process.env.META_GRAPH_API_VERSION || 'v27.0';
  const endpoint = imageUrl ? `${version}/${pageId}/photos` : `${version}/${pageId}/feed`;
  const body = new URLSearchParams(imageUrl ? { url: imageUrl, caption: post.caption, access_token: token } : { message: post.caption, access_token: token });
  const response = await fetch(`https://graph.facebook.com/${endpoint}`, { method: 'POST', body, cache: 'no-store' });
  const result = await response.json().catch(() => ({}));
  if (!response.ok || result.error) throw new Error(result.error?.message || 'Facebook rejected the post.');
  return { status: 'published', post_id: result.id || result.post_id || '' };
}

async function publishInstagram(post: SocialPost, imageUrl: string) {
  const userId = process.env.META_IG_USER_ID;
  const token = process.env.META_IG_ACCESS_TOKEN;
  if (!userId || !token) throw new Error('Instagram is not connected. Configure META_IG_USER_ID and META_IG_ACCESS_TOKEN.');
  if (!imageUrl) throw new Error('Instagram publishing needs a public HTTPS product or campaign image URL.');
  const version = process.env.META_GRAPH_API_VERSION || 'v27.0';
  const host = process.env.META_IG_GRAPH_HOST || 'graph.instagram.com';
  const createBody = new URLSearchParams({ image_url: imageUrl, caption: post.caption, access_token: token });
  const createResponse = await fetch(`https://${host}/${version}/${userId}/media`, { method: 'POST', body: createBody, cache: 'no-store' });
  const created = await createResponse.json().catch(() => ({}));
  if (!createResponse.ok || created.error || !created.id) throw new Error(created.error?.message || 'Instagram could not create the media container.');

  const publishBody = new URLSearchParams({ creation_id: created.id, access_token: token });
  const publishResponse = await fetch(`https://${host}/${version}/${userId}/media_publish`, { method: 'POST', body: publishBody, cache: 'no-store' });
  const published = await publishResponse.json().catch(() => ({}));
  if (!publishResponse.ok || published.error || !published.id) throw new Error(published.error?.message || 'Instagram did not publish the media container.');
  return { status: 'published', post_id: published.id };
}

async function publishTikTok(post: SocialPost, imageUrl: string) {
  const token = await getTikTokAccessToken();
  if (!token) throw new Error('TikTok is not connected. Connect the creator account in AI Office.');
  if (!imageUrl) throw new Error('TikTok photo publishing needs a public HTTPS image on a verified domain.');
  const privacy = post.tiktok_privacy || '';
  if (!privacy) throw new Error('TikTok audience was not approved for this post.');
  const headers = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json; charset=UTF-8' };

  const creatorResponse = await fetch('https://open.tiktokapis.com/v2/post/publish/creator_info/query/', { method: 'POST', headers, body: '{}', cache: 'no-store' });
  const creator = await creatorResponse.json().catch(() => ({}));
  if (!creatorResponse.ok || creator.error?.code !== 'ok') throw new Error(creator.error?.message || 'TikTok creator authorization could not be verified.');
  if (!(creator.data?.privacy_level_options || []).includes(privacy)) throw new Error('Configured TikTok privacy option is not allowed for the connected creator account.');

  const response = await fetch('https://open.tiktokapis.com/v2/post/publish/content/init/', {
    method: 'POST',
    headers,
    cache: 'no-store',
    body: JSON.stringify({
      post_info: { title: post.product_name || 'Exousia & Co.', description: post.caption.slice(0, 2200), privacy_level: privacy, disable_comment: false, auto_add_music: false },
      source_info: { source: 'PULL_FROM_URL', photo_images: [imageUrl], photo_cover_index: 0 },
      post_mode: 'DIRECT_POST',
      media_type: 'PHOTO',
    }),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok || result.error?.code !== 'ok' || !result.data?.publish_id) throw new Error(result.error?.message || 'TikTok did not accept the post.');
  return { status: 'processing', publish_id: result.data.publish_id };
}

async function publishToPlatform(platform: string, post: SocialPost, imageUrl: string) {
  if (platform === 'facebook') return publishFacebook(post, imageUrl);
  if (platform === 'instagram') return publishInstagram(post, imageUrl);
  if (platform === 'tiktok') return publishTikTok(post, imageUrl);
  throw new Error(`Unsupported platform: ${platform}`);
}

function getFinalStatus(results: Record<string, any>, platforms: string[]) {
  const values = platforms.map((platform) => results[platform]?.status);
  if (values.some((status) => status === 'processing')) return 'publishing';
  const successCount = values.filter((status) => status === 'published').length;
  if (successCount === platforms.length) return 'published';
  if (successCount > 0) return 'partial';
  return 'failed';
}

function collectErrors(results: Record<string, any>) {
  return Object.entries(results).filter(([, result]) => result?.status === 'failed').map(([platform, result]) => `${platform}: ${result?.error || 'Publishing failed.'}`);
}

async function savePost(id: string, status: string, results: Record<string, any>, errors: string[]) {
  await serviceRequest(`social_posts?id=eq.${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: { Prefer: 'return=minimal' },
    body: JSON.stringify({ status, platform_results: results, last_error: errors.length ? errors.join(' · ').slice(0, 2000) : null, published_at: status === 'published' ? new Date().toISOString() : null, updated_at: new Date().toISOString() }),
  });
}

export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  const authorization = req.headers.get('authorization') || '';
  if (!secret || authorization !== `Bearer ${secret}`) return NextResponse.json({ error: 'Unauthorized.' }, { status: 401 });
  if (!supabaseUrl() || !serviceKey()) return NextResponse.json({ error: 'Supabase server configuration is incomplete.' }, { status: 503 });

  try {
    const claimed = await serviceRequest('rpc/claim_due_social_posts', { method: 'POST', body: '{}' }) as SocialPost[];
    const processed: Array<{ id: string; status: string }> = [];
    for (const post of Array.isArray(claimed) ? claimed : []) {
      const results: Record<string, any> = { ...(post.platform_results || {}) };
      const errors: string[] = [];
      const imageUrl = absoluteMediaUrl(post.media_url);
      for (const platform of post.platforms) {
        try { results[platform] = await publishToPlatform(platform, post, imageUrl); }
        catch (error: any) { results[platform] = { status: 'failed', error: error?.message || 'Publish failed.' }; errors.push(`${platform}: ${results[platform].error}`); }
      }
      const status = getFinalStatus(results, post.platforms);
      await savePost(post.id, status, results, errors);
      processed.push({ id: post.id, status });
    }

    const pending = await serviceRequest('social_posts?status=eq.publishing&select=id,caption,platforms,media_url,tiktok_privacy,platform_results,created_at&limit=25') as SocialPost[];
    const tiktokToken = await getTikTokAccessToken().catch(() => '');
    for (const post of Array.isArray(pending) ? pending : []) {
      if (post.platform_results?.tiktok?.status !== 'processing' || !post.platform_results.tiktok.publish_id) continue;
      const response = await fetch('https://open.tiktokapis.com/v2/post/publish/status/fetch/', {
        method: 'POST',
        headers: { Authorization: `Bearer ${tiktokToken}`, 'Content-Type': 'application/json' },
        cache: 'no-store',
        body: JSON.stringify({ publish_id: post.platform_results.tiktok.publish_id }),
      });
      const data = await response.json().catch(() => ({}));
      const tiktokStatus = data?.data?.status;
      if (response.ok && data.error?.code === 'ok' && tiktokStatus === 'PUBLISH_COMPLETE') {
        const results = { ...(post.platform_results || {}), tiktok: { ...post.platform_results.tiktok, status: 'published', post_id: data.data.publicaly_available_post_id?.[0] || '' } };
        const status = getFinalStatus(results, post.platforms);
        await savePost(post.id, status, results, collectErrors(results));
        processed.push({ id: post.id, status });
      } else if (response.status === 429 || response.status >= 500) {
        continue;
      } else if (!response.ok || data.error?.code !== 'ok' || ['FAILED', 'SEND_TO_USER_INBOX'].includes(tiktokStatus)) {
        const results = { ...(post.platform_results || {}), tiktok: { ...post.platform_results.tiktok, status: 'failed', error: data.error?.message || `TikTok status: ${tiktokStatus || 'unknown'}` } };
        const status = getFinalStatus(results, post.platforms);
        await savePost(post.id, status, results, collectErrors(results));
        processed.push({ id: post.id, status });
      } else if (post.created_at && Date.now() - new Date(post.created_at).getTime() > 72 * 60 * 60 * 1000) {
        const results = { ...(post.platform_results || {}), tiktok: { ...post.platform_results.tiktok, status: 'failed', error: 'TikTok did not confirm this post within 72 hours.' } };
        const status = getFinalStatus(results, post.platforms);
        await savePost(post.id, status, results, collectErrors(results));
        processed.push({ id: post.id, status });
      }
    }

    const staleBefore = new Date(Date.now() - 20 * 60 * 1000).toISOString();
    const stale = await serviceRequest(`social_posts?status=eq.publishing&updated_at=lt.${encodeURIComponent(staleBefore)}&select=id,platforms,platform_results&limit=25`) as SocialPost[];
    for (const post of Array.isArray(stale) ? stale : []) {
      if (post.platform_results?.tiktok?.status === 'processing') continue;
      const results = { ...(post.platform_results || {}) };
      for (const platform of post.platforms) {
        if (!results[platform]) results[platform] = { status: 'failed', error: 'Publisher stopped before recording a platform result.' };
      }
      await savePost(post.id, 'failed', results, ['Publisher stopped before recording a final result. Check platform history before trying again to avoid duplicate posts.']);
      processed.push({ id: post.id, status: 'failed' });
    }

    return NextResponse.json({ ok: true, processed });
  } catch (error: any) {
    return NextResponse.json({ error: error?.message || 'Social publishing job failed.' }, { status: 500 });
  }
}

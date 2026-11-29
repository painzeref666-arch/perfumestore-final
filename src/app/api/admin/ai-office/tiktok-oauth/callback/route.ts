import { timingSafeEqual } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { saveTikTokTokens } from '@/lib/tiktok-oauth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const redirectUri = () => process.env.TIKTOK_REDIRECT_URI || 'https://www.exousiaandco.com/api/admin/ai-office/tiktok-oauth/callback';

export async function GET(req: NextRequest) {
  const url = new URL('/admin/ai-office', req.url);
  const stateCookie = req.cookies.get('tiktok_oauth_state')?.value || '';
  const stateParam = req.nextUrl.searchParams.get('state') || '';
  const cookieBytes = Buffer.from(stateCookie);
  const paramBytes = Buffer.from(stateParam);
  const validState = cookieBytes.length > 0 && cookieBytes.length === paramBytes.length && timingSafeEqual(cookieBytes, paramBytes);
  if (!validState) {
    url.searchParams.set('tiktok', 'state-error');
    return NextResponse.redirect(url);
  }

  const code = req.nextUrl.searchParams.get('code') || '';
  const providerError = req.nextUrl.searchParams.get('error_description') || req.nextUrl.searchParams.get('error') || '';
  if (!code || providerError) {
    url.searchParams.set('tiktok', 'denied');
    return NextResponse.redirect(url);
  }

  try {
    const clientKey = process.env.TIKTOK_CLIENT_KEY || '';
    const clientSecret = process.env.TIKTOK_CLIENT_SECRET || '';
    if (!clientKey || !clientSecret) throw new Error('TikTok OAuth credentials are not configured.');
    const body = new URLSearchParams({ client_key: clientKey, client_secret: clientSecret, code, grant_type: 'authorization_code', redirect_uri: redirectUri() });
    const tokenResponse = await fetch('https://open.tiktokapis.com/v2/oauth/token/', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body, cache: 'no-store' });
    const tokens = await tokenResponse.json().catch(() => ({}));
    if (!tokenResponse.ok || !tokens.access_token || !tokens.refresh_token || !tokens.open_id) throw new Error(tokens.error_description || 'TikTok did not return valid authorization tokens.');
    await saveTikTokTokens(tokens);
    url.searchParams.set('tiktok', 'connected');
  } catch {
    url.searchParams.set('tiktok', 'connect-error');
  }
  const finalResponse = NextResponse.redirect(url);
  finalResponse.cookies.delete('tiktok_oauth_state');
  return finalResponse;
}

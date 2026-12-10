import { randomBytes, timingSafeEqual } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { verifyAdminRequest } from '@/lib/admin-server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const admin = await verifyAdminRequest(req);
  if (!admin.ok) return NextResponse.json({ error: admin.error }, { status: 401 });
  const clientKey = process.env.TIKTOK_CLIENT_KEY || '';
  const redirectUri = process.env.TIKTOK_REDIRECT_URI || 'https://www.exousiaandco.com/api/admin/ai-office/tiktok-oauth/callback';
  if (!clientKey) return NextResponse.json({ error: 'TikTok Client Key is not configured in Vercel.' }, { status: 503 });
  if (!redirectUri.startsWith('https://')) return NextResponse.json({ error: 'TikTok redirect URI must use HTTPS.' }, { status: 503 });

  const state = randomBytes(32).toString('base64url');
  const authorize = new URL('https://www.tiktok.com/v2/auth/authorize/');
  authorize.searchParams.set('client_key', clientKey);
  authorize.searchParams.set('response_type', 'code');
  authorize.searchParams.set('scope', 'user.info.basic,video.publish');
  authorize.searchParams.set('redirect_uri', redirectUri);
  authorize.searchParams.set('state', state);
  const response = NextResponse.json({ authorizeUrl: authorize.toString() });
  response.cookies.set('tiktok_oauth_state', state, { httpOnly: true, secure: true, sameSite: 'lax', path: '/api/admin/ai-office/tiktok-oauth/callback', maxAge: 600 });
  return response;
}

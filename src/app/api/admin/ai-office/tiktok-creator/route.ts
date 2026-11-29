import { NextRequest, NextResponse } from 'next/server';
import { verifyAdminRequest } from '@/lib/admin-server';
import { getTikTokAccessToken } from '@/lib/tiktok-oauth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const admin = await verifyAdminRequest(req);
  if (!admin.ok) return NextResponse.json({ error: admin.error }, { status: 401 });
  try {
    const token = await getTikTokAccessToken();
    if (!token) return NextResponse.json({ error: 'Connect TikTok in AI Office to load creator options.' }, { status: 503 });
    const response = await fetch('https://open.tiktokapis.com/v2/post/publish/creator_info/query/', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json; charset=UTF-8' },
      body: '{}',
      cache: 'no-store',
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok || result.error?.code !== 'ok') return NextResponse.json({ error: result.error?.message || 'Could not read TikTok creator options.' }, { status: 502 });
    return NextResponse.json({ username: result.data?.creator_username || '', privacyOptions: result.data?.privacy_level_options || [] });
  } catch (error: any) {
    return NextResponse.json({ error: error?.message || 'Could not reach TikTok.' }, { status: 502 });
  }
}

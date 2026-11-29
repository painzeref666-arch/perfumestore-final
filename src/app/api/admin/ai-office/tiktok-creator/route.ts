import { NextRequest, NextResponse } from 'next/server';
import { verifyAdminRequest } from '@/lib/admin-server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const admin = await verifyAdminRequest(req);
  if (!admin.ok) return NextResponse.json({ error: admin.error }, { status: 401 });
  const token = process.env.TIKTOK_ACCESS_TOKEN;
  if (!token) return NextResponse.json({ error: 'TikTok developer authorization is not configured.' }, { status: 503 });

  try {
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

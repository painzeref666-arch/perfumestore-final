import { NextRequest, NextResponse } from 'next/server';
import { verifyAdminRequest } from '@/lib/admin-server';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function GET(req: NextRequest) {
  const admin = await verifyAdminRequest(req);
  if (!admin.ok) return NextResponse.json({ error: admin.error }, { status: 401 });
  return NextResponse.json({
    ai: Boolean(process.env.OPENAI_API_KEY),
    publisher: Boolean(process.env.CRON_SECRET && process.env.SUPABASE_SERVICE_ROLE_KEY && process.env.NEXT_PUBLIC_SITE_URL),
    facebook: Boolean(process.env.META_PAGE_ID && process.env.META_PAGE_ACCESS_TOKEN),
    instagram: Boolean(process.env.META_IG_USER_ID && process.env.META_IG_ACCESS_TOKEN),
    tiktok: Boolean(process.env.TIKTOK_ACCESS_TOKEN),
  });
}

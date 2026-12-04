
import { NextRequest } from 'next/server';

export async function verifyCustomerRequest(req: NextRequest) {
  const token = (req.headers.get('authorization') || '').match(/^Bearer\s+(.+)$/i)?.[1];

  if (!token) {
    return { ok: false as const, error: 'Please sign in to continue.' };
  }

  const base = (process.env.NEXT_PUBLIC_SUPABASE_URL || '').replace(/\/$/, '');
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '';

  if (!base || !anon) {
    return { ok: false as const, error: 'Authentication service is unavailable.' };
  }

  try {
    const response = await fetch(`${base}/auth/v1/user`, {
      cache: 'no-store',
      headers: {
        apikey: anon,
        Authorization: `Bearer ${token}`,
      },
    });

    if (!response.ok) {
      return { ok: false as const, error: 'Your session expired. Please sign in again.' };
    }

    const user = await response.json();

    if (!user?.id || !user?.email) {
      return { ok: false as const, error: 'A valid customer account is required.' };
    }

    return {
      ok: true as const,
      user: {
        id: String(user.id),
        email: String(user.email).trim().toLowerCase(),
      },
    };
  } catch {
    return { ok: false as const, error: 'Could not verify your customer session.' };
  }
}

import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

const supabaseUrl = () => (process.env.NEXT_PUBLIC_SUPABASE_URL || '').replace(/\/$/, '');
const serviceKey = () => process.env.SUPABASE_SERVICE_ROLE_KEY || '';

function encryptionKey() {
  const value = process.env.SOCIAL_TOKEN_ENCRYPTION_KEY || '';
  const key = Buffer.from(value, 'base64');
  if (key.length !== 32) throw new Error('SOCIAL_TOKEN_ENCRYPTION_KEY must be a base64-encoded 32-byte key.');
  return key;
}

export function encryptTikTokToken(value: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', encryptionKey(), iv);
  const encrypted = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()]);
  return `v1.${iv.toString('base64url')}.${cipher.getAuthTag().toString('base64url')}.${encrypted.toString('base64url')}`;
}

export function decryptTikTokToken(value: string) {
  const [version, iv, tag, encrypted] = value.split('.');
  if (version !== 'v1' || !iv || !tag || !encrypted) throw new Error('Stored TikTok authorization is invalid. Reconnect TikTok.');
  const decipher = createDecipheriv('aes-256-gcm', encryptionKey(), Buffer.from(iv, 'base64url'));
  decipher.setAuthTag(Buffer.from(tag, 'base64url'));
  return Buffer.concat([decipher.update(Buffer.from(encrypted, 'base64url')), decipher.final()]).toString('utf8');
}

async function supabaseRequest(path: string, init?: RequestInit) {
  const key = serviceKey();
  const base = supabaseUrl();
  if (!key || !base) throw new Error('Supabase server configuration is incomplete.');
  const response = await fetch(`${base}/rest/v1/${path}`, {
    ...init,
    cache: 'no-store',
    headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', ...(init?.headers || {}) },
  });
  const text = await response.text();
  const data = text ? JSON.parse(text) : null;
  if (!response.ok) throw new Error(data?.message || `Supabase returned ${response.status}.`);
  return data;
}

export async function saveTikTokTokens(tokens: { access_token: string; refresh_token: string; expires_in: number; refresh_expires_in: number; open_id: string; scope?: string }) {
  await supabaseRequest('social_platform_connections?on_conflict=platform', {
    method: 'POST',
    headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
    body: JSON.stringify({
      platform: 'tiktok',
      encrypted_access_token: encryptTikTokToken(tokens.access_token),
      encrypted_refresh_token: encryptTikTokToken(tokens.refresh_token),
      access_expires_at: new Date(Date.now() + tokens.expires_in * 1000).toISOString(),
      refresh_expires_at: new Date(Date.now() + tokens.refresh_expires_in * 1000).toISOString(),
      open_id: tokens.open_id,
      scopes: tokens.scope || '',
      updated_at: new Date().toISOString(),
    }),
  });
}

export async function getTikTokAccessToken() {
  const rows = await supabaseRequest('social_platform_connections?platform=eq.tiktok&select=encrypted_access_token,encrypted_refresh_token,access_expires_at,refresh_expires_at&limit=1') as Array<Record<string, string>>;
  const row = rows?.[0];
  if (!row) return '';
  if (new Date(row.access_expires_at).getTime() > Date.now() + 5 * 60 * 1000) return decryptTikTokToken(row.encrypted_access_token);
  if (new Date(row.refresh_expires_at).getTime() <= Date.now()) throw new Error('TikTok authorization expired. Reconnect the account in AI Office.');

  const clientKey = process.env.TIKTOK_CLIENT_KEY || '';
  const clientSecret = process.env.TIKTOK_CLIENT_SECRET || '';
  if (!clientKey || !clientSecret) throw new Error('TikTok OAuth credentials are not configured.');
  const body = new URLSearchParams({ client_key: clientKey, client_secret: clientSecret, grant_type: 'refresh_token', refresh_token: decryptTikTokToken(row.encrypted_refresh_token) });
  const response = await fetch('https://open.tiktokapis.com/v2/oauth/token/', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body, cache: 'no-store' });
  const result = await response.json().catch(() => ({}));
  if (!response.ok || !result.access_token || !result.refresh_token) throw new Error(result.error_description || 'TikTok token refresh failed. Reconnect the account in AI Office.');
  await saveTikTokTokens(result);
  return result.access_token as string;
}

export async function getTikTokConnection() {
  const rows = await supabaseRequest('social_platform_connections?platform=eq.tiktok&select=open_id,scopes,updated_at&limit=1') as Array<Record<string, string>>;
  return rows?.[0] || null;
}

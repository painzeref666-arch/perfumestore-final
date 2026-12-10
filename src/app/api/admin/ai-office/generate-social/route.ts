import { NextRequest, NextResponse } from 'next/server';
import { verifyAdminRequest } from '@/lib/admin-server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const allowedPlatforms = new Set(['facebook', 'instagram', 'tiktok']);

function extractText(response: any) {
  return (response?.output || [])
    .flatMap((item: any) => item?.content || [])
    .filter((item: any) => item?.type === 'output_text' && typeof item.text === 'string')
    .map((item: any) => item.text)
    .join('\n')
    .trim();
}

export async function POST(req: NextRequest) {
  const admin = await verifyAdminRequest(req);
  if (!admin.ok) return NextResponse.json({ error: admin.error }, { status: 401 });

  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) return NextResponse.json({ error: 'AI drafting is not configured yet. Add OPENAI_API_KEY to Vercel Environment Variables.' }, { status: 503 });

  const body = await req.json().catch(() => null);
  const task = typeof body?.task === 'string' ? body.task.trim() : '';
  const product = body?.product && typeof body.product === 'object' ? body.product : {};
  const platforms = Array.isArray(body?.platforms) ? body.platforms.filter((item: unknown) => typeof item === 'string' && allowedPlatforms.has(item)) : [];

  if (!task || task.length > 1200) return NextResponse.json({ error: 'Enter a task between 1 and 1,200 characters.' }, { status: 400 });
  if (!platforms.length) return NextResponse.json({ error: 'Choose at least one social platform.' }, { status: 400 });

  const context = {
    name: String(product.name || '').slice(0, 140),
    category: String(product.category || '').slice(0, 60),
    family: String(product.family || '').slice(0, 80),
    description: String(product.description || '').slice(0, 600),
    price: Number.isFinite(Number(product.price)) ? Number(product.price) : null,
    stock: Number.isFinite(Number(product.stock)) ? Number(product.stock) : null,
    url: String(product.url || '').slice(0, 300),
  };

  try {
    const response = await fetch('https://api.openai.com/v1/responses', {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      cache: 'no-store',
      body: JSON.stringify({
        model: process.env.OPENAI_MODEL || 'gpt-6.2-astra',
        store: false,
        max_output_tokens: 650,
        input: [
          {
            role: 'system',
            content: 'You are Exousia & Co. social media copywriter for a Philippine perfume, beauty, wellness, and event-scent business. Write natural, polished, platform-ready copy in the language requested by the task (otherwise concise Filipino-English). Use only facts supplied in the product context. Do not invent discounts, stock claims, product ingredients, medical or wellness outcomes, or event availability. Keep the caption concise, include a relevant call to action, and add a small number of useful hashtags. Return only the final caption text; no explanation or quotation marks.',
          },
          {
            role: 'user',
            content: `Task: ${task}\nPlatforms: ${platforms.join(', ')}\nProduct context (may be empty): ${JSON.stringify(context)}`,
          },
        ],
      }),
    });

    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
      const providerMessage = payload?.error?.message || `AI provider returned ${response.status}.`;
      return NextResponse.json({ error: providerMessage }, { status: response.status === 429 ? 429 : 502 });
    }

    const caption = extractText(payload);
    if (!caption) return NextResponse.json({ error: 'The AI returned an empty draft. Try refining the task.' }, { status: 502 });
    return NextResponse.json({ caption, model: process.env.OPENAI_MODEL || 'gpt-6.2-astra' });
  } catch (error: any) {
    return NextResponse.json({ error: error?.message || 'AI drafting request failed.' }, { status: 502 });
  }
}

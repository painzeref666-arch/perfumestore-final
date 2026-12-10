import { NextRequest, NextResponse } from 'next/server';
import { verifyAdminRequest } from '@/lib/admin-server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const roles = {
  scent: 'Scent Consultant: compare the active Exousia & Co. catalog and give useful, fact-based product recommendations.',
  events: 'Event Coordinator: prioritize event booking follow-ups and draft practical next steps for staff.',
  orders: 'Order Support: summarize operational issues from sanitized order data and identify what staff should review.',
} as const;

function extractText(response: any) {
  return (response?.output || []).flatMap((item: any) => item?.content || []).filter((item: any) => item?.type === 'output_text' && typeof item.text === 'string').map((item: any) => item.text).join('\n').trim();
}

export async function POST(req: NextRequest) {
  const admin = await verifyAdminRequest(req);
  if (!admin.ok) return NextResponse.json({ error: admin.error }, { status: 401 });
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) return NextResponse.json({ error: 'AI agents are not configured yet. Add OPENAI_API_KEY to the Vercel server environment.' }, { status: 503 });

  const body = await req.json().catch(() => null);
  const agent = body?.agent as keyof typeof roles;
  const task = typeof body?.task === 'string' ? body.task.trim() : '';
  const context = body?.context;
  if (!Object.prototype.hasOwnProperty.call(roles, agent)) return NextResponse.json({ error: 'Choose a valid agent.' }, { status: 400 });
  if (!task || task.length > 1200) return NextResponse.json({ error: 'Enter a task between 1 and 1,200 characters.' }, { status: 400 });
  if (!context || typeof context !== 'object' || JSON.stringify(context).length > 18000) return NextResponse.json({ error: 'The task data is missing or too large. Narrow the task and try again.' }, { status: 400 });

  try {
    const response = await fetch('https://api.openai.com/v1/responses', {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      cache: 'no-store',
      body: JSON.stringify({
        model: process.env.OPENAI_MODEL || 'gpt-6.2-astra',
        store: false,
        max_output_tokens: 900,
        input: [
          { role: 'system', content: `You are an AI staff member for Exousia & Co., a Philippine perfume, beauty, wellness, and event-scent business. ${roles[agent]} Follow the staff task. Use only facts in the supplied store data; say when information is missing. Never invent prices, stock, bookings, order statuses, discounts, product ingredients, or medical claims. Do not expose personal customer data. Write concise, clear Filipino-English unless the task requests another language. Return a useful result with brief reasoning and concrete next steps, not generic filler.` },
          { role: 'user', content: `Staff task: ${task}\nCurrent store data: ${JSON.stringify(context)}` },
        ],
      }),
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) return NextResponse.json({ error: payload?.error?.message || `AI provider returned ${response.status}.` }, { status: response.status === 429 ? 429 : 502 });
    const output = extractText(payload);
    if (!output) return NextResponse.json({ error: 'The AI returned an empty result. Try refining the task.' }, { status: 502 });
    return NextResponse.json({ output, model: process.env.OPENAI_MODEL || 'gpt-6.2-astra' });
  } catch (error: any) {
    return NextResponse.json({ error: error?.message || 'AI task failed.' }, { status: 502 });
  }
}

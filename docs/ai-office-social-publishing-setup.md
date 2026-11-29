# AI Office and automatic social publishing

## What this adds

- Mika, Bea, and Nico accept editable task instructions, use the current catalog, event inquiries, or sanitized order data with an AI model, and save their results in AI Office history.
- Luna creates a new caption from the selected task and live product facts, then saves it as a draft.
- Staff can edit a draft, preview its caption and selected channels, choose a TikTok audience when applicable, and approve a future posting time.
- A scheduled worker publishes approved posts to configured Facebook Pages, Instagram professional accounts, and TikTok accounts. Results and failures are saved in the queue.
- The worker never selects drafts. Only an admin's explicit `Approve & schedule` action changes a post to the scheduled state.

## Setup before using the queue

1. In Supabase SQL Editor, run [`supabase/social_publishing_upgrade.sql`](../supabase/social_publishing_upgrade.sql).
2. In Vercel Project → Settings → Environment Variables, add the server-only variables below. Do not prefix secrets with `NEXT_PUBLIC_`.
3. In the GitHub repository Settings → Secrets and variables → Actions, add `SOCIAL_PUBLISH_CRON_SECRET`. Set the same random value as `CRON_SECRET` in Vercel.
4. Merge the feature branch to the production branch after preview review. GitHub scheduled workflows only run from the repository's default branch.
5. After production deploys, use the AI Office page to draft, review, and schedule a test post.

## Vercel server environment variables

Required for AI drafting and agent analysis:

- `OPENAI_API_KEY` — server-side API key with billing enabled.
- `OPENAI_MODEL` — optional; defaults to `gpt-6.2-astra`.

Required for the scheduled publisher:

- `NEXT_PUBLIC_SUPABASE_URL`
- `SUPABASE_SERVICE_ROLE_KEY` — keep this secret; it is only read by the server publisher.
- `CRON_SECRET` — a long random value, also stored in GitHub Actions secrets as `SOCIAL_PUBLISH_CRON_SECRET`.
- `NEXT_PUBLIC_SITE_URL` — canonical production origin, such as `https://exousiaandco.com`; used to make local product image paths publicly reachable.

Facebook Page:

- `META_PAGE_ID`
- `META_PAGE_ACCESS_TOKEN`
- `META_GRAPH_API_VERSION` — optional; defaults to `v27.0`.

Instagram professional account:

- `META_IG_USER_ID`
- `META_IG_ACCESS_TOKEN`
- `META_IG_GRAPH_HOST` — optional; defaults to `graph.instagram.com` for Instagram Login.

TikTok:

- `TIKTOK_CLIENT_KEY` and `TIKTOK_CLIENT_SECRET` — from the TikTok developer app; server-side only.
- `TIKTOK_REDIRECT_URI` — `https://www.exousiaandco.com/api/admin/ai-office/tiktok-oauth/callback`; register this exact URL in Login Kit.
- `SOCIAL_TOKEN_ENCRYPTION_KEY` — base64-encoded 32-byte key used to encrypt OAuth access and refresh tokens before storage. Generate with `node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"` and keep it private.
- The admin starts authorization from AI Office. OAuth tokens are encrypted in the server-only `social_platform_connections` table and refreshed by the publisher.
- TikTok audience is selected per post from the creator account's current privacy options; it is not hard-coded in environment settings.

Facebook and Instagram require an app and account permissions for content publishing. TikTok requires Content Posting API access and `video.publish` authorization. TikTok photo publishing uses a public image URL; the developer must verify ownership of the URL domain/prefix and pass the platform audit for public posts. This implementation posts product/campaign photos to TikTok; video creative upload is not implemented.

## Scheduling worker

`.github/workflows/social-post-publisher.yml` calls the production publishing endpoint every 15 minutes and can also be run manually from GitHub Actions. Scheduled runs can be delayed under GitHub Actions load. It does not run from Vercel Preview deployments. The publisher validates `CRON_SECRET`, atomically claims due scheduled posts in Supabase, records per-platform results, and polls TikTok's asynchronous publish status.

## First safe launch

Use a low-risk test post, select only one platform, approve a future time, and confirm the result in Social Publishing Queue. Connect other platforms after their credentials and permissions are verified. Never paste API keys or access tokens into chat, source code, or `NEXT_PUBLIC_` variables.

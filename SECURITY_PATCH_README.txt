EXOUSIA SECURITY PATCH - DEC 4

What changed
1. Added src/lib/supabase-admin.ts. It uses SUPABASE_SERVICE_ROLE_KEY only on the server.
2. Added POST /api/checkout. Checkout form now sends the order and payment image to this API.
3. Payment proof upload now goes through the server and stores an object path, not a public URL.
4. Admin order API uses service-role REST for admin reads/writes and creates short-lived signed proof URLs.
5. Admin product API uses service-role REST for product writes. Public product reads remain on anon key.
6. Added Stage 1 SQL to make payment-proofs private.

Required Vercel environment variables
- NEXT_PUBLIC_SUPABASE_URL
- NEXT_PUBLIC_SUPABASE_ANON_KEY
- SUPABASE_SERVICE_ROLE_KEY (server-only; NEVER prefix with NEXT_PUBLIC_)

Deployment order
A. Confirm SUPABASE_SERVICE_ROLE_KEY is set in Vercel Production, Preview only if needed.
B. Deploy this code first.
C. Test one controlled GCash/Maya checkout; verify order appears in Admin and proof opens there.
D. Only after the test passes, run supabase/security/01_private_payment_proofs.sql in Supabase SQL Editor.
E. Test checkout again and confirm the proof is not publicly accessible by its object URL.

Important limitations / remaining work
- Do NOT run broad table GRANT/REVOKE or RLS changes yet. Several other pages still use direct browser-side Supabase operations.
- Public order tracking and invoice lookup still need an identity-verification redesign.
- Server must independently calculate product prices, coupon eligibility, shipping and discounts before production hardening; current patch validates totals but still accepts client-submitted unit prices.
- Storage policies are dropped by name pattern; inspect existing payment-proof policies first and retain a copy of their definitions before applying SQL.
- Build and end-to-end tests are required in the deployment environment before considering this complete.

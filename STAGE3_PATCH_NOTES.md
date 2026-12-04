# Exousia & Co. — Stage 3 Customer Order Experience

## Included
- Checkout success now prominently highlights the tracking code, explains that the customer should save it, and offers a Copy button.
- Checkout success links to Track Order, My Account / My Orders, and the invoice.
- Added `/api/account/orders`, which validates the Supabase access token against Supabase Auth and derives the email from the authenticated user. It returns only customer-facing order fields and queries orders for that email server-side.
- Customer account order history now uses the authenticated API instead of selecting all `orders` rows in the browser and filtering them client-side.
- Each order history card shows order date, tracking code, line items, total, status, and separate Track your order / View invoice links.
- Checkout API normalizes Philippine mobile numbers into `+63` format before storing the order. The public tracking endpoint already normalizes legacy local `09...` and international `+63...` formats for comparison.

## Deployment
1. Keep a copy of the current deployed source ZIP as rollback.
2. Extract this ZIP and merge/replace the included `src` files into the existing repository, preserving `.env.local` locally and all Vercel environment variables.
3. Commit and push; wait for Vercel Production deployment to finish.
4. Test with a new customer order using a phone entered as `09XXXXXXXXX`; verify the admin order and customer tracking accept the canonical `+63...` value.
5. Sign in at `/account` with the same email used at checkout. Confirm only that email's orders appear, with correct line items and Track your order button.
6. Test tracking code + email + phone on `/track`.

## Important limitations
- Existing orders remain discoverable by account email only if the checkout email matches the Supabase Auth account email. Guest orders are still trackable with tracking code, email, and phone.
- This patch does not change database RLS or grants, does not change the private payment-proof bucket, and does not change invoice route authorization. Continue to treat those as separate security remediation tasks.
- No live Supabase/Vercel changes are performed by this patch.

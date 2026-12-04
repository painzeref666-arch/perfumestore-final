# Exousia Stage 4B – Server-side Customer Operations

Based on the Stage 4A complete source ZIP.

## Included changes
- Added `src/lib/customer-server.ts` to validate Supabase customer access tokens server-side.
- Added `src/app/api/account/wishlist/route.ts` for customer-scoped wishlist reads/writes/deletes using the server-only service role.
- Updated `src/context/WishlistContext.tsx` to use the API for signed-in customers; guests retain local browser wishlist behavior.
- Added `src/app/api/account/rewards/route.ts` and updated `src/app/rewards/page.tsx` so reward history no longer queries the orders table directly from the browser.
- Added `src/app/api/coupons/validate/route.ts` and updated `src/lib/store-utils.ts` so checkout validates coupons through a server endpoint rather than direct browser table reads.
- Updated admin product seed/reset to call the existing admin-verified API rather than writing directly from the browser. The API now accepts a bounded list of up to 250 validated product rows.

## Install
Copy the included paths into the project root, preserving folders, and replace existing files when prompted. Push to GitHub and wait for Vercel Production deployment to become Ready.

## Required Vercel environment variables
This patch relies on the existing:
- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY`

Never put the service-role key in a `NEXT_PUBLIC_` variable or expose it to browser code. Do not send the key in chat.

## Important
- No SQL policies or grants are changed by this patch.
- `deductInventory` is intentionally disabled as a browser-side write; inventory deduction must be moved into a verified server-side order/payment workflow before any final table-permission lockdown. This patch does not implement that inventory workflow.
- Admin order PATCH field allowlisting and the remaining event-scents/media/admin direct operations remain for later remediation.
- Build/runtime verification against the live Vercel project has not been performed from this environment. Test on deployment before proceeding to SQL lockdown.

## Stage 4B test checklist
1. Login as Customer A; open Wishlist, add a product, refresh, confirm it remains.
2. Login as Customer B; confirm Customer A's wishlist is not shown.
3. As Customer B, add/remove a wishlist item; refresh and confirm it persists only for B.
4. Open Rewards while signed in; page should load paid orders or show a normal empty state, not a permission error.
5. Checkout with a valid coupon; verify discount matches the existing coupon configuration.
6. Checkout with an invalid coupon; it must be rejected.
7. Admin > Products > Seed Demo Data; verify it succeeds only while signed in as an authorized admin.
8. Confirm product catalog, checkout, order tracking, invoice, and admin order/payment-proof viewing still work.

Do not apply the SQL lockdown until the remaining direct writes are migrated and all tests pass.

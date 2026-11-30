# Products API Egress Optimization (Nov 30, 2026)

Changes in this patch:
- Replaced `select=*` in `/api/admin/products` with an explicit list of product fields.
- Reduced the products API row limit from 500 to 250.
- Added a short response cache policy (30 seconds with 60 seconds stale-while-revalidate).
- Removed the explicit `cache: 'no-store'` option from the ProductContext client fetch so the response cache policy can be used.

No Supabase SQL migration is required.

Validation note: source edits were inspected, but a full build was not verified because `npm ci` timed out in this environment.

If the catalog contains more than 250 products, this API will now return at most 250 newest rows. Review catalog size before deploying if you have more than 250 products.

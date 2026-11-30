EXOUSIA & CO. - PRODUCTS API EGRESS CACHE PATCH

CHANGE
- Adds a best-effort 60-second process-local cache for GET /api/admin/products.
- Cache is invalidated when product POST or DELETE requests are made.
- Keeps the existing product fields, payload structure, query limit, and admin write behavior intact.
- Adds X-Products-Cache: HIT/MISS response header for diagnostics.

WHY
The browser Network audit showed a products request of roughly 10.4 MB initiated by ProductContext.tsx.
This patch reduces repeated server-to-Supabase catalog transfers when requests hit the same running server instance within 60 seconds.

LIMITATIONS
- This is a process-local cache and may not persist across serverless instances/cold starts.
- It does NOT reduce the size of the product payload sent to a browser on a cache miss (or cache hit).
- It does NOT remove gallery/images or change product detail fetching.
- The Next build could not be verified in this environment because dependency installation timed out and the Next CLI was unavailable.

DEPLOY
Replace the source with this ZIP and deploy as usual. Verify product add/edit/delete and storefront product pages after deployment.
Use DevTools Network on /api/admin/products and inspect X-Products-Cache; HIT indicates a cache hit on that instance.

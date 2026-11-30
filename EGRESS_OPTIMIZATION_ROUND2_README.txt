EXOUSIA & CO. - EGRESS OPTIMIZATION ROUND 2

This update builds on the existing Products API cache patch.

ADDITIONAL CHANGE
- Adds a browser-side, in-memory 60-second product catalog cache shared across ProductProvider remounts.
- Deduplicates simultaneous product catalog fetches so concurrent provider mounts share one request.
- Invalidates the client cache before admin product add/edit/delete/reset operations, so subsequent refreshes can retrieve updated catalog data.
- Retains the existing product data model and API payload fields, to avoid breaking product galleries, variants, quiz/search, cart, or admin.

WHAT IT MAY REDUCE
- Repeated catalog downloads during navigation/remounts within the same browser session and cache window.
- Duplicate simultaneous catalog requests.

LIMITATIONS
- This does NOT reduce the size of the first catalog response (the observed ~10 MB payload).
- It does NOT remove Base64 images from database product fields.
- The cache is in-memory per browser tab/runtime and lasts up to 60 seconds; a full reload may reset it.
- This is an incremental safe optimization, not a confirmed reduction of Supabase Egress until usage and Network measurements are compared.

BUILD STATUS
- Build could not be verified: Next CLI was unavailable in the extracted environment (npm run build reported "next: not found").

DEPLOY/VERIFY
- Replace source with this ZIP and deploy using the usual GitHub/Vercel workflow.
- Test product listing/detail pages, variants, cart, quiz/search, and admin add/edit/delete.
- In DevTools Network, compare repeated /api/admin/products requests and transfer size after navigation/remounts.

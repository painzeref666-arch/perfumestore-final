EXOUSIA & CO. - EGRESS IMAGE MIGRATION

Included:
- Admin migration page: /admin/egress-migration
- API: /api/admin/products/migrate-images
- SQL setup: supabase/product_images_egress_migration.sql

IMPORTANT DEPLOY SEQUENCE:
1. Back up your Supabase database first.
2. Deploy this ZIP to Vercel.
3. In Supabase SQL Editor, run supabase/product_images_egress_migration.sql.
4. Log in to your site as an authorized admin.
5. Open https://www.exousiaandco.com/admin/egress-migration
6. Start the migration and wait for the result.
7. Review errors and verify product images, galleries, product pages, and admin editing.

The migration uploads Base64 main and gallery images to the public product-images-egress bucket. It patches the products row only after successful upload(s). It does NOT delete original Storage files or separately delete source Base64 data before the database patch. If a row update fails after uploads, orphaned Storage files may remain and the original DB row is unchanged.

This tool processes up to 250 products per run. Review the results; if your catalog exceeds 250 products, do not assume all products were scanned.

Build verification: not performed because dependencies (Next.js/node_modules) were not present in this environment.

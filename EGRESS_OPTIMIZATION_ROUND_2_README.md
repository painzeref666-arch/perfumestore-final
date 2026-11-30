# Exousia & Co. — Egress Optimization Round 2

This round focuses on product and site images:

- Remote HTTP(S) images now use Next.js Image optimization instead of being explicitly marked unoptimized.
- Supabase project subdomains are added to the remote image allowlist (`*.supabase.co`).
- Default optimized image quality is reduced to 72 to lower image payload size while retaining reasonable quality.
- The duplicate blurred image layer in `AppImage` is disabled. It used to render a second copy of the same image source in image cards and similar surfaces.
- Product browser cards no longer request the duplicate smart-fill image layer.
- Next.js optimized image cache minimum TTL is set to 3600 seconds (1 hour).

## Deploy

1. Back up the current project folder.
2. Replace the files in this ZIP with your project files (or merge the changes carefully).
3. Push to GitHub and deploy through Vercel.
4. Test homepage, collection/product pages, admin product image previews, wishlist, cart, and review media.

## Notes / limitations

- This optimization does not rewrite or compress original image files stored in Supabase. It uses Next.js image optimization and caching for images rendered through `AppImage`.
- Direct `<img>` tags, raw video sources, and image URLs outside `AppImage` are not optimized by this change.
- Images configured with `unoptimized` explicitly, or data/blob URLs, remain unoptimized.
- The Next.js image cache behavior depends on the hosting platform/cache availability. It is not a guarantee of a specific Egress reduction.

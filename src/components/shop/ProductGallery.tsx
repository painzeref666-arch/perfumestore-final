'use client';

import { useEffect, useMemo, useState, type SyntheticEvent } from 'react';
import AppImage from '@/components/ui/AppImage';

type ProductGalleryProps = {
  product: {
    name: string;
    image: string;
    family?: string;
    tag?: string;
    promo?: string;
    notes?: string[];
    gallery?: string[];
    image_gallery?: string[];
    gallery_images?: string[];
  };
};

function uniqueImages(images: Array<string | undefined | null>) {
  return Array.from(new Set(images.filter((img): img is string => Boolean(img && String(img).trim()))));
}

export default function ProductGallery({ product }: ProductGalleryProps) {
  const images = useMemo(() => {
    const extra = Array.isArray(product.gallery_images)
      ? product.gallery_images
      : Array.isArray(product.gallery)
        ? product.gallery
        : Array.isArray(product.image_gallery)
          ? product.image_gallery
          : [];

    return uniqueImages([product.image, ...extra]).slice(0, 4);
  }, [product.gallery, product.gallery_images, product.image, product.image_gallery]);

  const [active, setActive] = useState(images[0] || product.image);
  const [imageAspectRatio, setImageAspectRatio] = useState<number | null>(null);

  useEffect(() => {
    if (!images.includes(active)) setActive(images[0] || product.image);
  }, [active, images, product.image]);

  return (
    <div className="space-y-4">
      <div className="relative w-full overflow-hidden rounded-[2.75rem] border border-[#8b1e24]/15 bg-[#f5eee5] shadow-xl shadow-black/10" style={{ aspectRatio: imageAspectRatio ? String(imageAspectRatio) : '4 / 5' }}>
        <AppImage
          key={active}
          src={active}
          alt={product.name}
          fill
          sizes="(max-width:1024px) 100vw,50vw"
          className="object-contain p-0"
          onLoad={(event: SyntheticEvent<HTMLImageElement>) => {
            const image = event.currentTarget;
            if (image.naturalWidth > 0 && image.naturalHeight > 0) {
              setImageAspectRatio(image.naturalWidth / image.naturalHeight);
            }
          }}
          priority
        />
        <div className="pointer-events-none absolute inset-0 rounded-[2.75rem] ring-1 ring-inset ring-black/[0.025]" />
        <div className="absolute left-6 top-6 z-20 rounded-full bg-white/95 px-4 py-2 text-xs font-black uppercase tracking-[.18em] text-stone-950 shadow-md">
          {product.tag || product.promo || product.family || 'Featured'}
        </div>
      </div>

      {images.length > 1 && (
        <div className="grid grid-cols-4 gap-3">
          {images.map((img, index) => (
            <button
              key={`${img}-${index}`}
              type="button"
              onClick={() => setActive(img)}
              className={`relative aspect-square overflow-hidden rounded-2xl border bg-[#f5eee5] transition duration-200 ${active === img ? 'border-amber-500 ring-2 ring-amber-400/35' : 'border-[#8b1e24]/15 hover:border-[#8b1e24]/40'}`}
              aria-label={`View ${product.name} image ${index + 1}`}
              aria-pressed={active === img}
            >
              <AppImage
                src={img}
                alt={`${product.name} thumbnail ${index + 1}`}
                fill
                sizes="120px"
                className="object-contain p-0"
              />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

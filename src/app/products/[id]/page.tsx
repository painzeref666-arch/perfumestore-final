'use client';

import Link from 'next/link';
import { FormEvent, useEffect, useMemo, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Header from '@/components/Header';
import Footer from '@/components/Footer';
import Price from '@/components/Price';
import { inferProductAudience, type ConcentrationOption, type SizeOption } from '@/data/products';
import AudienceBadge from '@/components/shop/AudienceBadge';
import { getAvailableVariantOptions, getDefaultVariantOption, getLowestVariantPrice, PREORDER_LEAD_TIME, useProducts } from '@/context/ProductContext';
import { useCart } from '@/context/CartContext';
import WishlistButton from '@/components/shop/WishlistButton';
import ProductGallery from '@/components/shop/ProductGallery';
import StickyMobileAddToCart from '@/components/shop/StickyMobileAddToCart';

function StarRating({ rating }: { rating: number }) {
  const safeRating = Math.max(0, Math.min(5, Number(rating) || 5));
  return (
    <div className="flex items-center gap-1 text-amber-400" aria-label={`Rating ${safeRating} out of 5`}>
      {[1, 2, 3, 4, 5].map((star) => (
        <span key={star}>{star <= Math.round(safeRating) ? '★' : '☆'}</span>
      ))}
    </div>
  );
}

export default function ProductDetailPage() {
  const params = useParams<{ id: string }>();
  const productId = String(params?.id || '');
  const router = useRouter();
  const { products, activeProducts, loading } = useProducts();
  const { addToCart } = useCart();
  const product = useMemo(() => products.find((p) => p.id === productId && (p.active !== false || p.upcoming_enabled === true)), [products, productId]);
  const isComingSoonPreview = Boolean(product?.upcoming_enabled === true && product?.active === false);
  const [selectedVariantKey, setSelectedVariantKey] = useState('');
  const [added, setAdded] = useState(false);
  const [detailGallery, setDetailGallery] = useState<string[]>([]);
  const availableVariants = useMemo(() => product ? getAvailableVariantOptions(product) : [], [product]);
  const defaultVariant = useMemo(() => product ? getDefaultVariantOption(product) : null, [product]);
  const selectedVariant = availableVariants.find((option) => option.key === selectedVariantKey) || defaultVariant;
  const selectedSize = (selectedVariant?.size || '10ml') as SizeOption;
  const selectedConcentration = (selectedVariant?.concentration || 'EDP') as ConcentrationOption;
  useEffect(() => {
    let cancelled = false;
    setDetailGallery([]);
    if (!productId) return;
    fetch(`/api/products/${encodeURIComponent(productId)}`)
      .then((response) => response.ok ? response.json() : null)
      .then((json) => {
        if (!cancelled && Array.isArray(json?.data?.gallery_images)) setDetailGallery(json.data.gallery_images);
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [productId]);

  useEffect(() => {
    if (!availableVariants.some((option) => option.key === selectedVariantKey)) {
      setSelectedVariantKey(defaultVariant?.key || '');
    }
  }, [availableVariants, defaultVariant, selectedVariantKey]);



  if (loading) {
    return (
      <>
        <Header />
        <main className="min-h-screen bg-[#11110F] px-6 py-36 text-white">
          <div className="mx-auto max-w-7xl rounded-[2rem] border border-white/10 bg-white/5 p-10 font-black">Loading perfume...</div>
        </main>
        <Footer />
      </>
    );
  }

  if (!product) {
    return (
      <>
        <Header />
        <main className="min-h-screen bg-[#11110F] px-6 py-36 text-center text-white">
          <h1 className="text-5xl font-black">Product unavailable</h1>
          <p className="mt-4 text-white/60">This product is currently unavailable.</p>
          <Link href="/products" className="mt-8 inline-flex rounded-full bg-amber-700 px-7 py-4 font-black text-white">Back to Products</Link>
        </main>
        <Footer />
      </>
    );
  }

  const category = product.category === 'cosmetics' || product.category === 'wellness' || product.category === 'accessories' ? product.category : 'perfumes';
  const isPerfume = category === 'perfumes';
  const audience = isPerfume ? product.audience || inferProductAudience(product) : null;
  const isCosmetics = category === 'cosmetics';
  const isWellness = category === 'wellness';
  const isAccessories = category === 'accessories';
  const price = isPerfume ? (selectedVariant?.price || getLowestVariantPrice(product)) : Number(product.price || 0);
  const notes = product.notes?.length ? product.notes : product.family ? [product.family] : [isCosmetics ? 'Beauty essential' : isWellness ? 'Self-care essential' : isAccessories ? 'Everyday accessory' : 'Signature scent'];
  const productKindLabel = isCosmetics ? 'Cosmetic Type' : isWellness ? 'Wellness Type' : isAccessories ? 'Accessory Type' : 'Scent Family';
  const variantLabel = isCosmetics ? 'Shade / Finish' : isWellness ? 'Variant / Benefit' : isAccessories ? 'Style / Material' : 'Variation';
  const storyLabel = isCosmetics ? 'Beauty Details' : isWellness ? 'Wellness Details' : isAccessories ? 'Accessory Details' : 'Fragrance Story';
  const fallbackDescription = isCosmetics
    ? 'A beauty essential made for polished everyday confidence.'
    : isWellness
      ? 'A self-care product made for daily balance and premium wellness.'
      : isAccessories
        ? 'A thoughtfully selected accessory to complement your everyday routine.'
        : 'A premium fragrance selected for everyday confidence and special moments.';

  async function handleCheckout() {
    const currentProduct = product!;
    const ok = await addToCart(currentProduct.id, isPerfume ? selectedSize : '10ml', isPerfume ? selectedConcentration : 'EDP', 1);
    if (!ok) return;
    router.push('/checkout');
  }

  async function handleAdd() {
    const currentProduct = product!;
    const ok = await addToCart(currentProduct.id, isPerfume ? selectedSize : '10ml', isPerfume ? selectedConcentration : 'EDP', 1);
    if (!ok) return;
    setAdded(true);
    logActivity({ type: 'cart', title: 'Added to cart', detail: isPerfume ? `${currentProduct.name} • ${selectedSize} • ${selectedConcentration}` : `${currentProduct.name} • ${currentProduct.category || 'Product'}`, amount: price });
    window.setTimeout(() => setAdded(false), 1800);
  }

  return (
    <>
      <Header />
      <main className="product-detail-page min-h-screen bg-[#F5F0E8] px-5 py-32 text-[#271719] dark:bg-[#1E090D] dark:text-[#F7F0E8] sm:px-6">
        <div className="mx-auto max-w-7xl">
          <nav className="mb-10 flex items-center gap-2 text-xs font-bold text-white/40">
            <Link href="/products" className="hover:text-amber-300">Collections</Link>
            <span>›</span>
            <span className="text-white">{product.name}</span>
          </nav>

          <section className="grid gap-12 lg:grid-cols-2 lg:items-start">
            <div className="animate-[fadeIn_.7s_ease-out_both]">
              <ProductGallery product={{ ...(product as any), gallery_images: detailGallery }} />
            </div>

            <div className="animate-[slideUp_.7s_ease-out_.08s_both] lg:pt-5">
              <p className="text-xs font-black uppercase tracking-[.28em] text-amber-400">{product.family}</p>
              <h1 className="mt-3 text-5xl font-black leading-none tracking-tight md:text-7xl">{product.name}</h1>
              <p className="mt-5 max-w-2xl text-lg leading-8 text-white/65">{product.description || fallbackDescription}</p>

              {isComingSoonPreview && (
                <div className="mt-6 rounded-2xl border border-amber-400/30 bg-amber-500/10 p-5">
                  <p className="text-xs font-black uppercase tracking-[.25em] text-amber-300">Coming Soon</p>
                  <p className="mt-2 font-semibold text-white/80">This product is a preview and is not available for purchase yet.</p>
                </div>
              )}

              <div className="mt-7 flex flex-wrap items-center gap-3">
                <StarRating rating={product.rating} />
                <span className="font-black">{Number(product.rating || 5).toFixed(1)}</span>
                <Link href={`/reviews?product=${encodeURIComponent(product.id)}`} className="rounded-full border border-white/15 px-3 py-1 text-sm font-semibold text-white/70 transition hover:border-amber-300/60 hover:text-amber-200" aria-label={`Read customer reviews for ${product.name}`}>({product.reviews || 0} reviews) · Read reviews</Link>
                {audience && <AudienceBadge audience={audience} />}
                <span className="rounded-full bg-amber-500/15 px-3 py-1 text-xs font-black text-amber-200">{Number(product.stock || 0) <= 0 ? `Pre-order · ${PREORDER_LEAD_TIME}` : `Stock: ${product.stock}`}</span>
              </div>

              {product.event && <div className="mt-6 rounded-3xl border border-amber-400/30 bg-amber-500/10 p-4 font-bold text-amber-100">{product.event}</div>}

              <div className="mt-8 grid gap-3 sm:grid-cols-2">
                {isPerfume ? (
                  <>
                    <InfoCard
                      label="Variation"
                      value={
                        selectedConcentration === 'EDP'
                          ? 'Eau de Parfum'
                          : selectedConcentration === 'Extrait'
                            ? 'Extrait de Parfum'
                            : 'Eau de Toilette'
                      }
                    />
                    <InfoCard label="Size" value={selectedSize} />
                    <InfoCard label="Scent Family" value={product.family} />
                    <InfoCard label="Notes" value={notes.slice(0, 3).join(' · ')} />
                  </>
                ) : (
                  <>
                    <InfoCard label={productKindLabel} value={product.family || (isCosmetics ? 'Cosmetics' : isWellness ? 'Wellness' : 'Accessories')} />
                    <InfoCard label={variantLabel} value={product.size || notes.slice(0, 2).join(' · ') || 'Standard'} />
                    <InfoCard label={isCosmetics ? 'Finish / Flavor' : 'Benefits'} value={notes.slice(0, 3).join(' · ')} />
                    <InfoCard label="Category" value={isCosmetics ? 'Cosmetics' : isWellness ? 'Wellness' : 'Accessories'} />
                  </>
                )}
              </div>

              {isPerfume && (
                <section className="mt-8">
                  <p className="mb-3 text-xs font-black uppercase tracking-[.2em] text-white/45">Choose available perfume option</p>
                  {availableVariants.length > 1 ? (
                    <select
                      value={selectedVariant?.key || ''}
                      onChange={(event) => setSelectedVariantKey(event.target.value)}
                      className="w-full rounded-2xl border border-white/15 bg-white/5 px-5 py-4 font-black text-white outline-none focus:border-amber-400"
                    >
                      {availableVariants.map((option) => (
                        <option key={option.key} value={option.key} className="text-stone-950">
                          {option.label} — ₱{option.price.toLocaleString()}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <div className="rounded-2xl border border-amber-400/30 bg-amber-500/10 px-5 py-4">
                      <p className="font-black">{selectedVariant?.label || 'Unavailable'}</p>
                      <p className="mt-1 text-sm text-white/55">This is the only priced option currently available.</p>
                    </div>
                  )}
                </section>
              )}

              <div className="mt-8 flex items-end gap-4">
                <Price amount={price} className="text-5xl font-black" />
                <span className="pb-2 text-sm font-bold text-white/45">{isPerfume ? `${selectedSize} · ${selectedConcentration}` : product.size || product.family || (isCosmetics ? 'Cosmetics' : 'Wellness')}</span>
              </div>

              {!isComingSoonPreview && (
                <div className="mt-7 flex flex-col gap-3 sm:flex-row">
                  <WishlistButton productId={product.id} className="h-14 w-full text-2xl sm:w-16" />
                  <button onClick={handleAdd} disabled={isPerfume && availableVariants.length === 0} className="flex-1 rounded-2xl bg-amber-600 px-7 py-4 font-black text-white transition hover:bg-amber-500 disabled:cursor-not-allowed disabled:opacity-50">
                    {added ? 'Added to Cart ✓' : <>{Number(product.stock || 0) <= 0 ? 'Pre-order' : 'Add to Cart'} — <Price amount={price} /></>}
                  </button>
                  <button onClick={handleCheckout} disabled={product.stock <= 0 || (isPerfume && availableVariants.length === 0)} className="rounded-2xl border border-white/15 bg-white/5 px-7 py-4 text-center font-black transition hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-50">Buy Now / Checkout</button>
                </div>
              )}
              {isComingSoonPreview && (
                <Link href="/products" className="mt-7 inline-flex rounded-full border border-amber-400/30 bg-amber-500/10 px-7 py-4 font-black text-amber-200 transition hover:bg-amber-500/20">Explore Available Products</Link>
              )}

              <div className="mt-6 flex flex-wrap gap-4 text-xs font-bold text-white/45">
                <span>🚚 Free shipping on premium orders</span>
                <span>↩️ 30-day returns</span>
                <span>🔒 Secure checkout</span>
              </div>
            </div>
          </section>






        </div>
      </main>
      {!isComingSoonPreview && <StickyMobileAddToCart price={price} preorder={Number(product.stock || 0) <= 0} disabled={isPerfume && availableVariants.length === 0} added={added} onAdd={handleAdd} />}
      <Footer />
    </>
  );
}

function InfoCard({ label, value }: { label: string; value: string }) {
  return <div className="rounded-2xl border border-white/15 bg-white/5 px-4 py-3"><p className="text-[10px] font-black uppercase tracking-[.18em] text-white/35">{label}</p><p className="mt-1 text-sm font-black text-white">{value}</p></div>;
}

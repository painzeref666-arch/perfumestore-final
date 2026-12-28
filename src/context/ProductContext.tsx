'use client';

import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import {
  products as defaultProducts,
  type Product,
  type ProductVariant,
  type SizeOption,
  type ConcentrationOption,
} from '@/data/products';
import { isSupabaseConfigured, productToRow, rowToProduct, supabase, supabaseConfigError, withTimeout } from '@/lib/supabase';
import { adminFetch } from '@/lib/admin-client';

export type ManagedProduct = Product & {
  category?: 'perfumes' | 'cosmetics' | 'wellness' | string;
  event?: string;
  promo?: string;
  salePrice?: number;
  active?: boolean;
  upcoming_enabled?: boolean;
  upcoming_badge?: string;
  upcoming_description?: string;
  upcoming_order?: number;
};

type ProductContextValue = {
  products: ManagedProduct[];
  activeProducts: ManagedProduct[];
  loading: boolean;
  usingSupabase: boolean;
  error: string;
  addProduct: (p: ManagedProduct) => Promise<void>;
  updateProduct: (id: string, p: Partial<ManagedProduct>) => Promise<void>;
  deleteProduct: (id: string) => Promise<void>;
  resetProducts: () => Promise<void>;
  refreshProducts: () => Promise<void>;
};

const C = createContext<ProductContextValue | undefined>(undefined);
export const PREORDER_LEAD_TIME = '7–10 days';
// Share the catalog payload across provider remounts in the same browser session.
// This avoids repeated catalog downloads during navigation within the cache window.
const PRODUCT_CLIENT_CACHE_TTL_MS = 60_000;
let productClientCache: { products: ManagedProduct[]; expiresAt: number } | null = null;
let productClientFetch: Promise<ManagedProduct[] | null> | null = null;
function invalidateProductClientCache() { productClientCache = null; productClientFetch = null; }
const KEY = 'perfumestore-products-v5-supabase-fallback';
const DEMO_PRODUCT_IDS = new Set([
  'velvet-noir',
  'bloom-eclat',
  'oud-royale',
  'citrus-muse',
  'midnight-cedar',
  'aqua-lumiere',
]);
const seed: ManagedProduct[] = defaultProducts.map((p, index) => ({
  ...p,
  active: true,
  category: p.category || 'perfumes',
  promo: p.tag,
  event: '',
  hero_enabled: index < 4,
  hero_badge: p.tag,
  hero_title: p.name,
  hero_description: p.description,
  hero_button_text: 'View Perfume',
  hero_button_link: `/products/${p.id}`,
  hero_order: index + 1,
}));

function mergeById(products: ManagedProduct[], product: ManagedProduct) {
  return products.some((p) => p.id === product.id)
    ? products.map((p) => (p.id === product.id ? product : p))
    : [product, ...products];
}

function isDemoProduct(product: ManagedProduct) {
  return DEMO_PRODUCT_IDS.has(product.id);
}

export function ProductProvider({ children }: { children: React.ReactNode }) {
  const [products, setProducts] = useState<ManagedProduct[]>(seed);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const saveLocal = (next: ManagedProduct[]) => {
    setProducts(next);
    try {
      localStorage.setItem(KEY, JSON.stringify(next));
    } catch {}
  };

  const getLocalProducts = () => {
    try {
      const saved = localStorage.getItem(KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        return Array.isArray(parsed) && parsed.length > 0 ? parsed : null;
      }
    } catch {}
    return null;
  };

  const loadLocal = () => {
    const savedProducts = getLocalProducts();
    if (savedProducts) {
      setProducts(savedProducts);
      return;
    }
    setProducts(seed);
  };

  const refreshProducts = async (forceFresh = false) => {
    setLoading(true);
    setError('');

    try {
      if (!isSupabaseConfigured || !supabase) {
        if (supabaseConfigError) setError(`${supabaseConfigError} Using built-in demo products for now.`);
        loadLocal();
        return;
      }

      let catalog: ManagedProduct[] | null = null;
      if (!forceFresh && productClientCache && productClientCache.expiresAt > Date.now()) {
        catalog = productClientCache.products;
      } else {
        const loadCatalog = async () => {
          const response = forceFresh
            ? await adminFetch('/api/admin/products?fresh=1', { cache: 'no-store' })
            : await fetch('/api/admin/products', { cache: 'force-cache' });
          const json = await response.json();
          if (!response.ok || json.error) throw new Error(json.error || 'Could not load products.');
          if (!Array.isArray(json.data)) return null;
          return json.data.map(rowToProduct);
        };
        if (forceFresh) {
          catalog = await loadCatalog();
        } else {
          if (!productClientFetch) productClientFetch = loadCatalog();
          try {
            catalog = await productClientFetch;
          } finally { productClientFetch = null; }
        }
        if (catalog) productClientCache = { products: catalog, expiresAt: Date.now() + PRODUCT_CLIENT_CACHE_TTL_MS };
      }

      if (!catalog || catalog.length === 0) {
        const savedProducts = getLocalProducts();
        if (savedProducts) {
          setError('Supabase products table is empty. Showing this browser backup so saved admin products can be recovered.');
          setProducts(savedProducts);
        } else {
          setProducts(seed);
        }
      } else {
        setProducts(catalog);
      }
    } catch (err: any) {
      setError(`Products are using backup mode. ${err?.message || 'Supabase request did not finish.'}`);
      loadLocal();
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    refreshProducts();
  }, []);

  const activeProducts = useMemo(
    () => products.filter((p) => p.active !== false && !isDemoProduct(p)),
    [products]
  );

  const saveProductViaApi = async (product: ManagedProduct) => {
    const row = productToRow(product);
    const response = await adminFetch('/api/admin/products', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ row }),
    });

    const json = await response.json();

    if (json.error) {
      setError(json.error);
      throw new Error(json.error);
    }

    await refreshProducts(true);
  };

  const addProduct = async (p: ManagedProduct) => {
    const product = { ...p, active: p.active !== false };

    if (isSupabaseConfigured) {
      invalidateProductClientCache();
      await saveProductViaApi(product);
      return;
    }

    saveLocal(mergeById(products, product));
  };

  const updateProduct = async (id: string, p: Partial<ManagedProduct>) => {
    const current = products.find((x) => x.id === id);
    const product = { ...current, ...p, id } as ManagedProduct;

    if (isSupabaseConfigured) {
      invalidateProductClientCache();
      await saveProductViaApi(product);
      return;
    }

    saveLocal(products.map((x) => (x.id === id ? product : x)));
  };

  const deleteProduct = async (id: string) => {
    if (isSupabaseConfigured) {
      invalidateProductClientCache();
      const response = await adminFetch(`/api/admin/products?id=${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });

      const json = await response.json();

      if (json.error) {
        setError(json.error);
        throw new Error(json.error);
      }

      await refreshProducts(true);
      return;
    }

    saveLocal(products.filter((x) => x.id !== id));
  };

  const resetProducts = async () => {
    if (isSupabaseConfigured && supabase) {
      invalidateProductClientCache();
      const rows = seed.map(productToRow);
      const response = await adminFetch('/api/admin/products', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rows }),
      });
      const result = await response.json();
      if (!response.ok || result.error) {
        setError(result.error || 'Could not seed products.');
        throw new Error(result.error || 'Could not seed products.');
      }
      await refreshProducts(true);
      return;
    }
    saveLocal(seed);
  };

  return (
    <C.Provider
      value={{
        products,
        activeProducts,
        loading,
        usingSupabase: isSupabaseConfigured,
        error,
        addProduct,
        updateProduct,
        deleteProduct,
        resetProducts,
        refreshProducts,
      }}
    >
      {children}
    </C.Provider>
  );
}

export function useProducts() {
  const c = useContext(C);
  if (!c) throw new Error('useProducts must be used inside ProductProvider');
  return c;
}

export function makeProductId(name: string) {
  return (
    name
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '') || `product-${Date.now()}`
  );
}

export type AvailableVariantOption = {
  key: string;
  concentration: ConcentrationOption;
  size: SizeOption;
  price: number;
};

export const perfumeVariantOptions: Array<{
  concentration: ConcentrationOption;
  size: SizeOption;
  label: string;
}> = [
  { concentration: 'EDP', size: '10ml', label: '10ml · EDP' },
  { concentration: 'EDP', size: '85ml', label: '85ml · EDP' },
  { concentration: 'Extrait', size: '50ml', label: '50ml · Extrait' },
  { concentration: 'EDT', size: '50ml', label: '50ml · EDT' },
];

function variantPriceValue(product: ManagedProduct, concentration: ConcentrationOption, size: SizeOption) {
  const isSupported = perfumeVariantOptions.some(
    (option) => option.concentration === concentration && option.size === size
  );
  if (!isSupported) return 0;

  const variant = product.variants?.find((item) => item.concentration === concentration);
  const value = Number(variant?.prices?.[size] || 0);
  return Number.isFinite(value) && value > 0 ? value : 0;
}

export function getAvailableVariantOptions(product: ManagedProduct): AvailableVariantOption[] {
  const options = perfumeVariantOptions
    .map((option) => ({
      ...option,
      key: `${option.size}__${option.concentration}`,
      price: variantPriceValue(product, option.concentration, option.size),
    }))
    .filter((option) => option.price > 0);

  if (options.length > 0) return options;

  const hasVariants = Array.isArray(product.variants) && product.variants.length > 0;
  const fallback = Number(product.salePrice || product.price || 0);
  if (hasVariants || fallback <= 0) return [];

  return [{
    key: `fallback__${product.id}`,
    concentration: 'EDP',
    size: '10ml',
    label: '10ml · EDP',
    price: fallback,
  }];
}

export function getDefaultVariantOption(product: ManagedProduct): AvailableVariantOption | null {
  const options = getAvailableVariantOptions(product);
  if (!options.length) return null;

  return [...options].sort((a, b) => a.price - b.price)[0];
}

export function getLowestVariantPrice(product: ManagedProduct) {
  const option = getDefaultVariantOption(product);
  if (option) return option.price;
  const hasVariants = Array.isArray(product.variants) && product.variants.length > 0;
  return hasVariants ? 0 : Number(product.salePrice || product.price || 0);
}

export function getVariantPrice(
  product: ManagedProduct,
  size: SizeOption,
  concentration: ConcentrationOption
) {
  const exact = variantPriceValue(product, concentration, size);
  if (exact > 0) return exact;
  return getLowestVariantPrice(product);
}

export function defaultVariants(base = 999): ProductVariant[] {
  return [
    {
      concentration: 'EDP',
      prices: {
        '10ml': base,
        '15ml': 0,
        '50ml': 0,
        '85ml': Math.round(base * 5.2),
      },
    },
    {
      concentration: 'Extrait',
      prices: {
        '10ml': 0,
        '15ml': 0,
        '50ml': Math.round(base * 4.6),
        '85ml': 0,
      },
    },
    {
      concentration: 'EDT',
      prices: {
        '10ml': 0,
        '15ml': 0,
        '50ml': Math.round(base * 3.2),
        '85ml': 0,
      },
    },
  ];
}

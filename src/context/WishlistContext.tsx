'use client';

import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { supabase, isSupabaseConfigured } from '@/lib/supabase';
import { useProducts, type ManagedProduct } from '@/context/ProductContext';

type WishlistContextValue = {
  wishlistIds: string[];
  wishlistProducts: ManagedProduct[];
  loading: boolean;
  isWishlisted: (productId: string) => boolean;
  toggleWishlist: (productId: string) => Promise<void>;
  removeFromWishlist: (productId: string) => Promise<void>;
  refreshWishlist: () => Promise<void>;
};

const C = createContext<WishlistContextValue | undefined>(undefined);
const KEY = 'exousia-wishlist-v1';

function normalizeIds(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return Array.from(new Set(value.map((id) => String(id || '').trim()).filter(Boolean)));
}
function readLocal(): string[] {
  try { return normalizeIds(JSON.parse(localStorage.getItem(KEY) || '[]')); } catch { return []; }
}
function writeLocal(ids: string[]) {
  try { localStorage.setItem(KEY, JSON.stringify(normalizeIds(ids))); } catch {}
}
async function getAccessToken() {
  if (!supabase) return '';
  const { data } = await supabase.auth.getSession();
  return data.session?.access_token || '';
}
async function wishlistRequest(path: string, token: string, init: RequestInit = {}) {
  const response = await fetch(path, {
    ...init,
    cache: 'no-store',
    headers: { Authorization: `Bearer ${token}`, ...(init.headers || {}) },
  });
  const json = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(json.error || 'Wishlist request failed.');
  return json;
}

export function WishlistProvider({ children }: { children: React.ReactNode }) {
  const { activeProducts } = useProducts();
  const [wishlistIds, setWishlistIds] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);

  const refreshWishlist = async () => {
    setLoading(true);
    try {
      if (!isSupabaseConfigured || !supabase) {
        setWishlistIds(readLocal());
        return;
      }
      const token = await getAccessToken();
      if (!token) {
        setWishlistIds(readLocal());
        return;
      }
      const result = await wishlistRequest('/api/account/wishlist', token);
      const remoteIds = normalizeIds((result.data || []).map((item: any) => item.product_id));
      setWishlistIds(remoteIds);
      writeLocal(remoteIds);
    } catch {
      setWishlistIds(readLocal());
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void refreshWishlist();

    if (!supabase) return;

    const { data } = supabase.auth.onAuthStateChange((event) => {
      // Refresh only when the user's authentication state actually changes.
      // Token refreshes can happen when a browser tab becomes active again;
      // they do not require another Wishlist API request.
      if (
        event === 'SIGNED_IN' ||
        event === 'SIGNED_OUT' ||
        event === 'USER_UPDATED'
      ) {
        void refreshWishlist();
      }
    });

    return () => data.subscription.unsubscribe();
  }, []);

  const removeFromWishlist = async (productId: string) => {
    const next = wishlistIds.filter((id) => id !== productId);
    setWishlistIds(next);
    writeLocal(next);
    if (isSupabaseConfigured && supabase) {
      try {
        const token = await getAccessToken();
        if (token) await wishlistRequest(`/api/account/wishlist?product_id=${encodeURIComponent(productId)}`, token, { method: 'DELETE' });
      } catch { /* Local state remains usable; next refresh reconciles with server. */ }
    }
  };

  const toggleWishlist = async (productId: string) => {
    if (wishlistIds.includes(productId)) return removeFromWishlist(productId);
    const next = [...wishlistIds, productId];
    setWishlistIds(next);
    writeLocal(next);
    if (isSupabaseConfigured && supabase) {
      try {
        const token = await getAccessToken();
        if (token) await wishlistRequest('/api/account/wishlist', token, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ product_id: productId }),
        });
      } catch { /* Local state remains usable; next refresh reconciles with server. */ }
    }
  };

  const wishlistProducts = useMemo(
    () => activeProducts.filter((product) => wishlistIds.includes(product.id)),
    [activeProducts, wishlistIds]
  );

  return <C.Provider value={{ wishlistIds, wishlistProducts, loading, isWishlisted: (id) => wishlistIds.includes(id), toggleWishlist, removeFromWishlist, refreshWishlist }}>{children}</C.Provider>;
}

export function useWishlist() {
  const context = useContext(C);
  if (!context) throw new Error('useWishlist must be used inside WishlistProvider');
  return context;
}

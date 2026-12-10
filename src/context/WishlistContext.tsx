'use client';

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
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

// Keep a short-lived in-memory cache outside the component.
// This prevents duplicate GET requests if the provider remounts or an auth
// event fires shortly after the initial load (for example, when a tab wakes).
const REFRESH_CACHE_MS = 15 * 60 * 1000;
const wishlistCache = new Map<string, { ids: string[]; fetchedAt: number }>();
const wishlistRequests = new Map<string, Promise<string[]>>();

function normalizeIds(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return Array.from(new Set(value.map((id) => String(id || '').trim()).filter(Boolean)));
}

function readLocal(): string[] {
  try {
    return normalizeIds(JSON.parse(localStorage.getItem(KEY) || '[]'));
  } catch {
    return [];
  }
}

function writeLocal(ids: string[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(normalizeIds(ids)));
  } catch {
    // Keep wishlist usable even when local storage is unavailable.
  }
}

async function getSessionInfo() {
  if (!supabase) return null;
  const { data, error } = await supabase.auth.getSession();
  if (error || !data.session?.access_token || !data.session.user?.id) return null;

  return {
    token: data.session.access_token,
    userId: data.session.user.id,
  };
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

  const refreshWishlist = useCallback(async () => {
    if (!isSupabaseConfigured || !supabase) {
      const localIds = readLocal();
      setWishlistIds(localIds);
      return;
    }

    const session = await getSessionInfo();

    // Guest users use local storage only; do not call the Wishlist API.
    if (!session) {
      const localIds = readLocal();
      setWishlistIds(localIds);
      return;
    }

    const { token, userId } = session;
    const cached = wishlistCache.get(userId);

    // Reuse a recent successful result instead of calling the API again.
    if (cached && Date.now() - cached.fetchedAt < REFRESH_CACHE_MS) {
      setWishlistIds(cached.ids);
      writeLocal(cached.ids);
      return;
    }

    // If another mount/auth callback already started this user's request,
    // share that request rather than sending a duplicate.
    const existingRequest = wishlistRequests.get(userId);
    if (existingRequest) {
      setLoading(true);
      try {
        const ids = await existingRequest;
        setWishlistIds(ids);
        writeLocal(ids);
      } catch {
        setWishlistIds(readLocal());
      } finally {
        setLoading(false);
      }
      return;
    }

    setLoading(true);
    const request = (async () => {
      const result = await wishlistRequest('/api/account/wishlist', token);
      const ids = normalizeIds((result.data || []).map((item: any) => item.product_id));
      wishlistCache.set(userId, { ids, fetchedAt: Date.now() });
      return ids;
    })();

    wishlistRequests.set(userId, request);

    try {
      const ids = await request;
      setWishlistIds(ids);
      writeLocal(ids);
    } catch {
      setWishlistIds(readLocal());
    } finally {
      if (wishlistRequests.get(userId) === request) {
        wishlistRequests.delete(userId);
      }
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshWishlist();

    if (!supabase) return;

    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      // Only react to real sign-in/sign-out transitions. Token refresh events
      // are deliberately ignored because they do not change wishlist data.
      if (event === 'SIGNED_OUT') {
        setWishlistIds(readLocal());
        return;
      }

      if (event === 'SIGNED_IN' && session?.user?.id) {
        // The cache/in-flight guard prevents a duplicate if initial loading
        // has already fetched the same account's wishlist.
        void refreshWishlist();
      }
    });

    return () => {
      data.subscription.unsubscribe();
    };
  }, [refreshWishlist]);

  const removeFromWishlist = async (productId: string) => {
    const next = wishlistIds.filter((id) => id !== productId);
    setWishlistIds(next);
    writeLocal(next);

    if (!isSupabaseConfigured || !supabase) return;

    try {
      const session = await getSessionInfo();
      if (!session) return;

      await wishlistRequest(
        `/api/account/wishlist?product_id=${encodeURIComponent(productId)}`,
        session.token,
        { method: 'DELETE' },
      );

      wishlistCache.set(session.userId, { ids: next, fetchedAt: Date.now() });
    } catch {
      // Local state remains usable; a later refresh can reconcile with server.
    }
  };

  const toggleWishlist = async (productId: string) => {
    if (wishlistIds.includes(productId)) {
      await removeFromWishlist(productId);
      return;
    }

    const next = [...wishlistIds, productId];
    setWishlistIds(next);
    writeLocal(next);

    if (!isSupabaseConfigured || !supabase) return;

    try {
      const session = await getSessionInfo();
      if (!session) return;

      await wishlistRequest('/api/account/wishlist', session.token, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ product_id: productId }),
      });

      wishlistCache.set(session.userId, { ids: next, fetchedAt: Date.now() });
    } catch {
      // Local state remains usable; a later refresh can reconcile with server.
    }
  };

  const wishlistProducts = useMemo(
    () => activeProducts.filter((product) => wishlistIds.includes(product.id)),
    [activeProducts, wishlistIds],
  );

  return (
    <C.Provider
      value={{
        wishlistIds,
        wishlistProducts,
        loading,
        isWishlisted: (id) => wishlistIds.includes(id),
        toggleWishlist,
        removeFromWishlist,
        refreshWishlist,
      }}
    >
      {children}
    </C.Provider>
  );
}

export function useWishlist() {
  const context = useContext(C);
  if (!context) throw new Error('useWishlist must be used inside WishlistProvider');
  return context;
}

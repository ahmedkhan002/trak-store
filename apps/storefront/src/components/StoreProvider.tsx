'use client';

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { ToastStack, type ToastItem } from '@/components/ui/Toast';
import { trackAddToCart, trackRemoveFromCart } from '@/lib/analytics';
import { ApiClientError, apiFetch } from '@/lib/api';
import type { CartItemState, CustomerUser } from '@/lib/types';

interface StoreContextValue {
  cart: CartItemState[];
  cartCount: number;
  cartSubtotalPaisa: number;
  isCartOpen: boolean;
  setCartOpen: (open: boolean) => void;
  isSearchOpen: boolean;
  setSearchOpen: (open: boolean) => void;
  addToCart: (item: CartItemState, options?: { openDrawer?: boolean }) => Promise<void>;
  updateQuantity: (sku: string, quantity: number) => Promise<void>;
  removeFromCart: (sku: string) => Promise<void>;
  clearCart: () => Promise<void>;
  user: CustomerUser | null;
  accessToken: string | null;
  authReady: boolean;
  loginCustomer: (accessToken: string, user: CustomerUser) => Promise<void>;
  logoutCustomer: () => Promise<void>;
  refreshUser: () => Promise<void>;
  wishlistIds: string[];
  toggleWishlist: (productId: string) => Promise<void>;
  recentlyViewedSlugs: string[];
  recordRecentlyViewed: (slug: string) => void;
  notify: (message: string, tone?: ToastItem['tone']) => void;
}

const StoreContext = createContext<StoreContextValue | null>(null);

const GUEST_CART_KEY = 'trak_guest_cart_v1';
const GUEST_ID_KEY = 'trak_guest_id_v1';
const RECENT_KEY = 'trak_recent_v1';
const SESSION_HINT_KEY = 'trak_has_session_v1';

function getOrCreateGuestId(): string {
  if (typeof window === 'undefined') return '';
  let id = localStorage.getItem(GUEST_ID_KEY);
  if (!id) {
    id = `gst_${crypto.randomUUID()}`;
    localStorage.setItem(GUEST_ID_KEY, id);
  }
  return id;
}

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [cart, setCart] = useState<CartItemState[]>([]);
  const cartRef = useRef<CartItemState[]>([]);
  cartRef.current = cart;
  const [isCartOpen, setCartOpen] = useState(false);
  const [isSearchOpen, setSearchOpen] = useState(false);
  const [user, setUser] = useState<CustomerUser | null>(null);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [wishlistIds, setWishlistIds] = useState<string[]>([]);
  const [recentlyViewedSlugs, setRecentlyViewedSlugs] = useState<string[]>([]);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const notify = useCallback((message: string, tone: ToastItem['tone'] = 'info') => {
    const id = `${Date.now()}_${Math.random()}`;
    setToasts((prev) => [...prev.slice(-3), { id, tone, message }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3800);
  }, []);

  // Hydrate guest cart + recent views + silent refresh cookie session on mount
  useEffect(() => {
    let active = true;
    const savedCartRaw = localStorage.getItem(GUEST_CART_KEY);
    if (savedCartRaw && savedCartRaw !== '[]') {
      try {
        const parsed = JSON.parse(savedCartRaw) as CartItemState[];
        if (parsed.length > 0) setCart(parsed);
      } catch {
        // ignore invalid local cart
      }
    }
    const recentRaw = localStorage.getItem(RECENT_KEY);
    if (recentRaw && recentRaw !== '[]') {
      try {
        const parsedRecent = JSON.parse(recentRaw) as string[];
        if (parsedRecent.length > 0) setRecentlyViewedSlugs(parsedRecent);
      } catch {
        // ignore
      }
    }

    if (localStorage.getItem(SESSION_HINT_KEY) !== '1') {
      setAuthReady(true);
      return () => {
        active = false;
      };
    }

    (async () => {
      try {
        const res = await apiFetch<{ accessToken: string; user: CustomerUser }>(
          '/auth/refresh',
          { method: 'POST', retries: 0 }
        );
        if (!active) return;
        setAccessToken(res.accessToken);
        setUser(res.user);
        const [wl, serverCart] = await Promise.all([
          apiFetch<{ products: Array<{ id: string }> }>('/wishlist', {
            token: res.accessToken,
          }).catch(() => ({ products: [] })),
          apiFetch<{ items: CartItemState[] }>('/cart', {
            token: res.accessToken,
          }).catch(() => ({ items: [] })),
        ]);
        if (!active) return;
        setWishlistIds(wl.products.map((p) => p.id));
        if (serverCart.items.length > 0) {
          setCart(serverCart.items);
          localStorage.setItem(GUEST_CART_KEY, JSON.stringify(serverCart.items));
        }
      } catch {
        localStorage.removeItem(SESSION_HINT_KEY);
      } finally {
        if (active) setAuthReady(true);
      }
    })();

    return () => {
      active = false;
    };
  }, []);

  const syncCartRemote = useCallback(
    async (
      nextCart: CartItemState[],
      previousCart: CartItemState[],
      tokenOverride?: string | null
    ): Promise<boolean> => {
      localStorage.setItem(GUEST_CART_KEY, JSON.stringify(nextCart));
      const tk = tokenOverride !== undefined ? tokenOverride : accessToken;
      const guestId = getOrCreateGuestId();
      try {
        await apiFetch('/cart', {
          method: 'PUT',
          token: tk,
          guestSessionId: guestId,
          body: JSON.stringify({
            items: nextCart.map((i) => ({
              productId: i.productId,
              variantSku: i.variantSku,
              quantity: i.quantity,
            })),
          }),
        });
        return true;
      } catch (err) {
        if (err instanceof ApiClientError && err.status >= 400 && err.status < 500) {
          // Server rejected (e.g. out of stock or validation) — roll back optimistic update
          cartRef.current = previousCart;
          setCart(previousCart);
          localStorage.setItem(GUEST_CART_KEY, JSON.stringify(previousCart));
          notify(err.message, 'error');
          return false;
        }
        // Network/5xx keeps optimistic localStorage cart resilient
        return true;
      }
    },
    [accessToken, notify]
  );

  const addToCart = useCallback(
    async (item: CartItemState, options?: { openDrawer?: boolean }) => {
      const prev = cartRef.current;
      const existing = prev.find((p) => p.variantSku === item.variantSku);
      const nextState = existing
        ? prev.map((p) =>
            p.variantSku === item.variantSku
              ? {
                  ...p,
                  quantity: Math.min(
                    item.availableStock,
                    Math.min(10, existing.quantity + item.quantity)
                  ),
                }
              : p
          )
        : [...prev, item];
      cartRef.current = nextState;
      setCart(nextState);
      if (options?.openDrawer !== false) {
        setCartOpen(true);
      }

      const synced = await syncCartRemote(nextState, prev);
      if (synced) {
        trackAddToCart({
          sku: item.variantSku,
          title: item.title,
          sizeEu: item.sizeEu,
          pricePaisa: item.unitPricePaisa,
          quantity: item.quantity,
        });
        notify(`Added ${item.title} (EU ${item.sizeEu}) to bag`, 'success');
      }
    },
    [notify, syncCartRemote]
  );

  const updateQuantity = useCallback(
    async (sku: string, quantity: number) => {
      const prev = cartRef.current;
      const nextState =
        quantity <= 0
          ? prev.filter((i) => i.variantSku !== sku)
          : prev.map((i) =>
              i.variantSku === sku
                ? { ...i, quantity: Math.min(i.availableStock, Math.min(10, quantity)) }
                : i
            );
      cartRef.current = nextState;
      setCart(nextState);
      await syncCartRemote(nextState, prev);
    },
    [syncCartRemote]
  );

  const removeFromCart = useCallback(
    async (sku: string) => {
      const prev = cartRef.current;
      const removed = prev.find((i) => i.variantSku === sku);
      const nextState = prev.filter((i) => i.variantSku !== sku);
      cartRef.current = nextState;
      setCart(nextState);
      const synced = await syncCartRemote(nextState, prev);
      if (synced && removed) {
        trackRemoveFromCart({
          sku: removed.variantSku,
          title: removed.title,
          pricePaisa: removed.unitPricePaisa,
          quantity: removed.quantity,
        });
      }
    },
    [syncCartRemote]
  );

  const clearCart = useCallback(async () => {
    const prev = cartRef.current;
    cartRef.current = [];
    setCart([]);
    localStorage.removeItem(GUEST_CART_KEY);
    await syncCartRemote([], prev);
  }, [syncCartRemote]);

  const loginCustomer = useCallback(
    async (token: string, loggedUser: CustomerUser) => {
      localStorage.setItem(SESSION_HINT_KEY, '1');
      setAccessToken(token);
      setUser(loggedUser);
      if (cart.length > 0) {
        try {
          const merged = await apiFetch<{ items: CartItemState[] }>('/cart/merge', {
            method: 'POST',
            token,
            body: JSON.stringify({
              items: cart.map((i) => ({
                productId: i.productId,
                variantSku: i.variantSku,
                quantity: i.quantity,
              })),
            }),
          });
          setCart(merged.items);
          localStorage.setItem(GUEST_CART_KEY, JSON.stringify(merged.items));
        } catch {
          // keep local cart
        }
      } else {
        try {
          const serverCart = await apiFetch<{ items: CartItemState[] }>('/cart', { token });
          setCart(serverCart.items);
        } catch {
          // ignore
        }
      }
      try {
        const wl = await apiFetch<{ products: Array<{ id: string }> }>('/wishlist', { token });
        setWishlistIds(wl.products.map((p) => p.id));
      } catch {
        // ignore
      }
    },
    [cart]
  );

  const logoutCustomer = useCallback(async () => {
    localStorage.removeItem(SESSION_HINT_KEY);
    try {
      await apiFetch('/auth/logout', { method: 'POST', token: accessToken });
    } catch {
      // ignore
    }
    setAccessToken(null);
    setUser(null);
    setWishlistIds([]);
    notify('Signed out', 'info');
  }, [accessToken, notify]);

  const refreshUser = useCallback(async () => {
    if (!accessToken) return;
    try {
      const res = await apiFetch<{ user: CustomerUser }>('/auth/me', { token: accessToken });
      setUser(res.user);
    } catch {
      // ignore
    }
  }, [accessToken]);

  const toggleWishlist = useCallback(
    async (productId: string) => {
      if (!accessToken) {
        notify('Sign in under Account to save pairs to your wishlist', 'info');
        return;
      }
      // Optimistic toggle with rollback
      const wasSaved = wishlistIds.includes(productId);
      setWishlistIds((prev) =>
        wasSaved ? prev.filter((id) => id !== productId) : Array.from(new Set([...prev, productId]))
      );
      try {
        const res = await apiFetch<{ wishlisted: boolean }>('/wishlist/toggle', {
          method: 'POST',
          token: accessToken,
          body: JSON.stringify({ productId }),
        });
        setWishlistIds((prev) =>
          res.wishlisted
            ? Array.from(new Set([...prev, productId]))
            : prev.filter((id) => id !== productId)
        );
        notify(res.wishlisted ? 'Saved to wishlist' : 'Removed from wishlist', 'success');
      } catch {
        setWishlistIds((prev) =>
          wasSaved ? Array.from(new Set([...prev, productId])) : prev.filter((id) => id !== productId)
        );
        notify('Could not update wishlist', 'error');
      }
    },
    [accessToken, notify, wishlistIds]
  );

  const recordRecentlyViewed = useCallback((slug: string) => {
    setRecentlyViewedSlugs((prev) => {
      const next = [slug, ...prev.filter((s) => s !== slug)].slice(0, 6);
      localStorage.setItem(RECENT_KEY, JSON.stringify(next));
      return next;
    });
  }, []);

  const cartCount = useMemo(() => cart.reduce((s, i) => s + i.quantity, 0), [cart]);
  const cartSubtotalPaisa = useMemo(
    () => cart.reduce((s, i) => s + i.unitPricePaisa * i.quantity, 0),
    [cart]
  );

  const value = useMemo<StoreContextValue>(
    () => ({
      cart,
      cartCount,
      cartSubtotalPaisa,
      isCartOpen,
      setCartOpen,
      isSearchOpen,
      setSearchOpen,
      addToCart,
      updateQuantity,
      removeFromCart,
      clearCart,
      user,
      accessToken,
      authReady,
      loginCustomer,
      logoutCustomer,
      refreshUser,
      wishlistIds,
      toggleWishlist,
      recentlyViewedSlugs,
      recordRecentlyViewed,
      notify,
    }),
    [
      cart,
      cartCount,
      cartSubtotalPaisa,
      isCartOpen,
      isSearchOpen,
      addToCart,
      updateQuantity,
      removeFromCart,
      clearCart,
      user,
      accessToken,
      authReady,
      loginCustomer,
      logoutCustomer,
      refreshUser,
      wishlistIds,
      toggleWishlist,
      recentlyViewedSlugs,
      recordRecentlyViewed,
      notify,
    ]
  );

  return (
    <StoreContext.Provider value={value}>
      {children}
      <ToastStack toasts={toasts} onDismiss={dismissToast} />
    </StoreContext.Provider>
  );
}

export function useStore() {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore must be used inside StoreProvider');
  return ctx;
}

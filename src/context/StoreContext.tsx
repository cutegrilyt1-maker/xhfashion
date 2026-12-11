import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  where,
} from 'firebase/firestore';
import { auth, db, checkFirestoreHealth } from '../lib/firebase';
import {
  DEFAULT_BANNERS,
  DEFAULT_CATEGORIES,
  DEFAULT_PRODUCTS,
  DEFAULT_PUBLIC_SETTINGS,
} from '../lib/defaultData';
import { getEffectivePrice } from '../lib/validation';
import {
  clearStaticAdminSession,
  hasValidStaticAdminSession,
  verifyStaticAdminPin,
} from '../lib/adminPinFallback';
import type {
  Banner,
  CartItem,
  Category,
  Product,
  StorePublicSettings,
} from '../types';

const CART_STORAGE_KEY = 'xh_fashion_cart_v1';

interface StoreContextValue {
  authReady: boolean;
  user: User | null;
  isAdmin: boolean;
  adminToken: string | null;
  verifyAdminPin: (pin: string) => Promise<{ ok: boolean; error?: string }>;
  logoutAdmin: () => Promise<void>;
  firestoreConnected: boolean;
  firestoreStatusNote: string | null;
  products: Product[];
  allAdminProducts: Product[];
  categories: Category[];
  allAdminCategories: Category[];
  banners: Banner[];
  allAdminBanners: Banner[];
  settings: StorePublicSettings;
  loadingStore: boolean;
  usingStarterCatalog: boolean;
  refreshStorefront: (forceAdminFetch?: boolean) => Promise<void>;
  cart: CartItem[];
  cartCount: number;
  cartSubtotal: number;
  cartDrawerOpen: boolean;
  setCartDrawerOpen: (open: boolean) => void;
  searchOpen: boolean;
  setSearchOpen: (open: boolean) => void;
  addToCart: (product: Product, size: string, color: string, qty?: number) => { ok: boolean; error?: string };
  removeFromCart: (key: string) => void;
  updateCartQty: (key: string, qty: number) => void;
  updateCartVariant: (oldKey: string, newSize: string, newColor: string) => void;
  clearCart: () => void;
}

const StoreContext = createContext<StoreContextValue | undefined>(undefined);

function loadCartFromStorage(): CartItem[] {
  try {
    const raw = localStorage.getItem(CART_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [loadingStore, setLoadingStore] = useState(true);

  const [firestoreConnected, setFirestoreConnected] = useState(true);
  const [firestoreStatusNote, setFirestoreStatusNote] = useState<string | null>(null);

  const [products, setProducts] = useState<Product[]>(DEFAULT_PRODUCTS);
  const [allAdminProducts, setAllAdminProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>(DEFAULT_CATEGORIES);
  const [allAdminCategories, setAllAdminCategories] = useState<Category[]>([]);
  const [banners, setBanners] = useState<Banner[]>(DEFAULT_BANNERS);
  const [allAdminBanners, setAllAdminBanners] = useState<Banner[]>([]);
  const [settings, setSettings] = useState<StorePublicSettings>(DEFAULT_PUBLIC_SETTINGS);
  const [usingStarterCatalog, setUsingStarterCatalog] = useState(false);

  const [cart, setCart] = useState<CartItem[]>(() => loadCartFromStorage());
  const [cartDrawerOpen, setCartDrawerOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
    });
    return unsubscribe;
  }, []);

  useEffect(() => {
    let active = true;
    const checkSession = async () => {
      let serverRespondedJson = false;
      try {
        const res = await fetch('/api/admin/session', {
          method: 'GET',
          credentials: 'include',
        });
        const contentType = res.headers.get('content-type') || '';
        if (res.ok && contentType.includes('application/json')) {
          serverRespondedJson = true;
          const data = (await res.json()) as { authenticated?: boolean };
          if (active) setIsAdmin(Boolean(data.authenticated));
        }
      } catch {
        // Static hosting (e.g. Netlify) has no /api server
      }
      if (!serverRespondedJson && active) {
        setIsAdmin(hasValidStaticAdminSession());
      }
      if (active) setAuthReady(true);
    };
    void checkSession();
    return () => {
      active = false;
    };
  }, []);

  const verifyAdminPin = useCallback(async (pin: string): Promise<{ ok: boolean; error?: string }> => {
    let res: Response | null = null;
    try {
      res = await fetch('/api/admin/verify-pin', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        body: JSON.stringify({ pin }),
      });
    } catch {
      res = null;
    }

    if (res) {
      const contentType = res.headers.get('content-type') || '';
      if (contentType.includes('application/json')) {
        const data = (await res.json()) as { ok?: boolean; token?: string; error?: string };
        if (!res.ok || !data.ok) {
          return { ok: false, error: data.error || 'Invalid PIN.' };
        }
        if (data.token) {
          setAdminToken(data.token);
        }
        setIsAdmin(true);
        return { ok: true };
      }
    }

    // Fallback for static deployments (Netlify / Firebase Hosting) without Node backend
    const staticResult = await verifyStaticAdminPin(pin);
    if (!staticResult.ok) {
      return staticResult;
    }
    setIsAdmin(true);
    return { ok: true };
  }, []);

  const logoutAdmin = useCallback(async () => {
    try {
      await fetch('/api/admin/logout', {
        method: 'POST',
        credentials: 'include',
        headers: { 'X-Requested-With': 'XMLHttpRequest' },
      });
    } catch {
      // Ignore logout network error on static hosting
    }
    clearStaticAdminSession();
    setAdminToken(null);
    setIsAdmin(false);
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
    } catch {
      // Ignore storage quota errors
    }
  }, [cart]);

  const refreshStorefront = useCallback(
    async (forceAdminFetch = false) => {
      setLoadingStore(true);
      try {
        const health = await checkFirestoreHealth();
        setFirestoreConnected(health.connected);
        setFirestoreStatusNote(health.reason || null);

        if (!health.connected) {
          setProducts(DEFAULT_PRODUCTS);
          setCategories(DEFAULT_CATEGORIES);
          setBanners(DEFAULT_BANNERS);
          setSettings(DEFAULT_PUBLIC_SETTINGS);
          setUsingStarterCatalog(true);
          return;
        }

        // 1. Public store settings
        try {
          const settingsSnap = await getDoc(doc(db, 'settings', 'public'));
          if (settingsSnap.exists()) {
            setSettings({
              ...DEFAULT_PUBLIC_SETTINGS,
              ...(settingsSnap.data() as Partial<StorePublicSettings>),
            });
          } else {
            setSettings(DEFAULT_PUBLIC_SETTINGS);
          }
        } catch {
          setSettings(DEFAULT_PUBLIC_SETTINGS);
        }

        const adminMode = forceAdminFetch || isAdmin;

        // 2. Categories
        try {
          const catQ = adminMode
            ? query(collection(db, 'categories'), limit(100))
            : query(collection(db, 'categories'), where('isActive', '==', true), limit(100));
          const catSnap = await getDocs(catQ);
          if (!catSnap.empty) {
            const fetchedCats = catSnap.docs
              .map((d) => ({ id: d.id, ...(d.data() as Omit<Category, 'id'>) }))
              .sort((a, b) => (a.sortOrder ?? 99) - (b.sortOrder ?? 99));
            if (adminMode) setAllAdminCategories(fetchedCats);
            setCategories(fetchedCats.filter((c) => c.isActive));
          } else {
            if (adminMode) setAllAdminCategories([]);
            setCategories(DEFAULT_CATEGORIES);
          }
        } catch {
          setCategories(DEFAULT_CATEGORIES);
        }

        // 3. Banners
        try {
          const bannerQ = adminMode
            ? query(collection(db, 'banners'), limit(30))
            : query(collection(db, 'banners'), where('isActive', '==', true), limit(30));
          const bannerSnap = await getDocs(bannerQ);
          if (!bannerSnap.empty) {
            const fetchedBanners = bannerSnap.docs
              .map((d) => ({ id: d.id, ...(d.data() as Omit<Banner, 'id'>) }))
              .sort((a, b) => (a.sortOrder ?? 99) - (b.sortOrder ?? 99));
            if (adminMode) setAllAdminBanners(fetchedBanners);
            setBanners(fetchedBanners.filter((b) => b.isActive));
          } else {
            if (adminMode) setAllAdminBanners([]);
            setBanners(DEFAULT_BANNERS);
          }
        } catch {
          setBanners(DEFAULT_BANNERS);
        }

        // 4. Products
        try {
          const prodQ = adminMode
            ? query(collection(db, 'products'), limit(100))
            : query(collection(db, 'products'), where('isActive', '==', true), limit(100));
          const prodSnap = await getDocs(prodQ);
          if (!prodSnap.empty) {
            const fetchedProducts = prodSnap.docs
              .map((d) => ({ id: d.id, ...(d.data() as Omit<Product, 'id'>) }))
              .sort((a, b) => (a.sortOrder ?? 999) - (b.sortOrder ?? 999));
            if (adminMode) setAllAdminProducts(fetchedProducts);
            setProducts(fetchedProducts.filter((p) => p.isActive));
            setUsingStarterCatalog(false);
          } else {
            if (adminMode) setAllAdminProducts([]);
            setProducts(DEFAULT_PRODUCTS);
            setUsingStarterCatalog(true);
          }
        } catch {
          setProducts(DEFAULT_PRODUCTS);
          setUsingStarterCatalog(true);
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        console.warn('Storefront Firestore fallback active:', msg);
      } finally {
        setLoadingStore(false);
      }
    },
    [isAdmin]
  );

  useEffect(() => {
    if (authReady) {
      void refreshStorefront();
    }
  }, [authReady, isAdmin, refreshStorefront]);

  const addToCart = useCallback(
    (product: Product, size: string, color: string, qty = 1): { ok: boolean; error?: string } => {
      const sizeAvail =
        product.sizeStock && typeof product.sizeStock[size] === 'number'
          ? product.sizeStock[size]
          : product.stock;

      if (product.status === 'out_of_stock' || product.stock <= 0 || sizeAvail <= 0) {
        return { ok: false, error: `Size ${size} is currently out of stock.` };
      }

      const key = `${product.id}__${size}__${color}`;
      const effectivePrice = getEffectivePrice(product.price, product.discountPrice);

      let blockedError: string | undefined;

      setCart((prev) => {
        const existing = prev.find((item) => item.key === key);
        if (existing) {
          const nextQty = existing.qty + qty;
          if (nextQty > sizeAvail) {
            blockedError = `Only ${sizeAvail} piece(s) available in size ${size}.`;
            return prev;
          }
          return prev.map((item) =>
            item.key === key
              ? { ...item, qty: nextQty, price: effectivePrice, regularPrice: product.price, maxStock: sizeAvail }
              : item
          );
        }

        const safeQty = Math.min(qty, sizeAvail);
        return [
          ...prev,
          {
            key,
            productId: product.id,
            sku: product.sku,
            name: product.name,
            image: product.images[0] || '',
            size,
            color,
            qty: safeQty,
            price: effectivePrice,
            regularPrice: product.price,
            maxStock: sizeAvail,
          },
        ];
      });

      if (blockedError) return { ok: false, error: blockedError };
      return { ok: true };
    },
    []
  );

  const removeFromCart = useCallback((key: string) => {
    setCart((prev) => prev.filter((item) => item.key !== key));
  }, []);

  const updateCartQty = useCallback((key: string, qty: number) => {
    if (qty <= 0) {
      setCart((prev) => prev.filter((item) => item.key !== key));
      return;
    }
    setCart((prev) =>
      prev.map((item) =>
        item.key === key ? { ...item, qty: Math.min(qty, Math.max(1, item.maxStock)) } : item
      )
    );
  }, []);

  const updateCartVariant = useCallback(
    (oldKey: string, newSize: string, newColor: string) => {
      setCart((prev) => {
        const current = prev.find((item) => item.key === oldKey);
        if (!current) return prev;
        const product = products.find((p) => p.id === current.productId);
        const newMaxStock =
          product?.sizeStock && typeof product.sizeStock[newSize] === 'number'
            ? product.sizeStock[newSize]
            : current.maxStock;
        if (newMaxStock <= 0) return prev;

        const nextKey = `${current.productId}__${newSize}__${newColor}`;
        if (nextKey === oldKey) return prev;

        const duplicate = prev.find((item) => item.key === nextKey);
        if (duplicate) {
          return prev
            .filter((item) => item.key !== oldKey)
            .map((item) =>
              item.key === nextKey
                ? { ...item, qty: Math.min(item.qty + current.qty, newMaxStock), maxStock: newMaxStock }
                : item
            );
        }

        return prev.map((item) =>
          item.key === oldKey
            ? {
                ...item,
                key: nextKey,
                size: newSize,
                color: newColor,
                qty: Math.min(item.qty, newMaxStock),
                maxStock: newMaxStock,
              }
            : item
        );
      });
    },
    [products]
  );

  const clearCart = useCallback(() => {
    setCart([]);
  }, []);

  const cartCount = useMemo(() => cart.reduce((sum, item) => sum + item.qty, 0), [cart]);
  const cartSubtotal = useMemo(() => cart.reduce((sum, item) => sum + item.price * item.qty, 0), [cart]);

  const value: StoreContextValue = {
    authReady,
    user,
    isAdmin,
    adminToken,
    verifyAdminPin,
    logoutAdmin,
    firestoreConnected,
    firestoreStatusNote,
    products,
    allAdminProducts,
    categories,
    allAdminCategories,
    banners,
    allAdminBanners,
    settings,
    loadingStore,
    usingStarterCatalog,
    refreshStorefront,
    cart,
    cartCount,
    cartSubtotal,
    cartDrawerOpen,
    setCartDrawerOpen,
    searchOpen,
    setSearchOpen,
    addToCart,
    removeFromCart,
    updateCartQty,
    updateCartVariant,
    clearCart,
  };

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore(): StoreContextValue {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore must be used inside StoreProvider');
  return ctx;
}

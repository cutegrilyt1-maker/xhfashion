import type { Banner, Category, Order, Product, StorePublicSettings } from '../types';

const OFFLINE_STORAGE_KEY = 'xh_fashion_offline_store_v1';

export interface OfflineStoreState {
  products: Product[];
  deletedProductIds: string[];
  categories: Category[];
  deletedCategoryIds: string[];
  banners: Banner[];
  deletedBannerIds: string[];
  settings?: Partial<StorePublicSettings>;
  orders: Order[];
}

const EMPTY_STATE: OfflineStoreState = {
  products: [],
  deletedProductIds: [],
  categories: [],
  deletedCategoryIds: [],
  banners: [],
  deletedBannerIds: [],
  orders: [],
};

export function loadOfflineStore(): OfflineStoreState {
  try {
    const raw = localStorage.getItem(OFFLINE_STORAGE_KEY);
    if (!raw) return { ...EMPTY_STATE };
    const parsed = JSON.parse(raw) as Partial<OfflineStoreState>;
    return {
      products: Array.isArray(parsed.products) ? parsed.products : [],
      deletedProductIds: Array.isArray(parsed.deletedProductIds) ? parsed.deletedProductIds : [],
      categories: Array.isArray(parsed.categories) ? parsed.categories : [],
      deletedCategoryIds: Array.isArray(parsed.deletedCategoryIds) ? parsed.deletedCategoryIds : [],
      banners: Array.isArray(parsed.banners) ? parsed.banners : [],
      deletedBannerIds: Array.isArray(parsed.deletedBannerIds) ? parsed.deletedBannerIds : [],
      settings: parsed.settings && typeof parsed.settings === 'object' ? parsed.settings : undefined,
      orders: Array.isArray(parsed.orders) ? parsed.orders : [],
    };
  } catch {
    return { ...EMPTY_STATE };
  }
}

function saveOfflineStore(state: OfflineStoreState): void {
  try {
    localStorage.setItem(OFFLINE_STORAGE_KEY, JSON.stringify(state));
  } catch {
    throw new Error('Browser storage is full. Use smaller images or enable Cloud Firestore.');
  }
}

export function hasOfflinePendingChanges(): boolean {
  const s = loadOfflineStore();
  return (
    s.products.length > 0 ||
    s.deletedProductIds.length > 0 ||
    s.categories.length > 0 ||
    s.deletedCategoryIds.length > 0 ||
    s.banners.length > 0 ||
    s.deletedBannerIds.length > 0 ||
    Boolean(s.settings) ||
    s.orders.length > 0
  );
}

export function clearOfflineStore(): void {
  try {
    localStorage.removeItem(OFFLINE_STORAGE_KEY);
  } catch {
    // Ignore storage removal error
  }
}

export function saveOfflineProduct(product: Product): void {
  const state = loadOfflineStore();
  const idx = state.products.findIndex((p) => p.id === product.id);
  if (idx >= 0) {
    state.products[idx] = product;
  } else {
    state.products.unshift(product);
  }
  state.deletedProductIds = state.deletedProductIds.filter((id) => id !== product.id);
  saveOfflineStore(state);
}

export function deleteOfflineProduct(productId: string): void {
  const state = loadOfflineStore();
  state.products = state.products.filter((p) => p.id !== productId);
  if (!state.deletedProductIds.includes(productId)) {
    state.deletedProductIds.push(productId);
  }
  saveOfflineStore(state);
}

export function saveOfflineCategory(category: Category): void {
  const state = loadOfflineStore();
  const idx = state.categories.findIndex((c) => c.id === category.id);
  if (idx >= 0) {
    state.categories[idx] = category;
  } else {
    state.categories.push(category);
  }
  state.deletedCategoryIds = state.deletedCategoryIds.filter((id) => id !== category.id);
  saveOfflineStore(state);
}

export function deleteOfflineCategory(categoryId: string): void {
  const state = loadOfflineStore();
  state.categories = state.categories.filter((c) => c.id !== categoryId);
  if (!state.deletedCategoryIds.includes(categoryId)) {
    state.deletedCategoryIds.push(categoryId);
  }
  saveOfflineStore(state);
}

export function saveOfflineBanner(banner: Banner): void {
  const state = loadOfflineStore();
  const idx = state.banners.findIndex((b) => b.id === banner.id);
  if (idx >= 0) {
    state.banners[idx] = banner;
  } else {
    state.banners.unshift(banner);
  }
  state.deletedBannerIds = state.deletedBannerIds.filter((id) => id !== banner.id);
  saveOfflineStore(state);
}

export function deleteOfflineBanner(bannerId: string): void {
  const state = loadOfflineStore();
  state.banners = state.banners.filter((b) => b.id !== bannerId);
  if (!state.deletedBannerIds.includes(bannerId)) {
    state.deletedBannerIds.push(bannerId);
  }
  saveOfflineStore(state);
}

export function saveOfflineSettings(settings: Partial<StorePublicSettings>): void {
  const state = loadOfflineStore();
  state.settings = { ...(state.settings || {}), ...settings };
  saveOfflineStore(state);
}

export function saveOfflineOrder(order: Order): void {
  const state = loadOfflineStore();
  const idx = state.orders.findIndex((o) => o.id === order.id);
  if (idx >= 0) {
    state.orders[idx] = order;
  } else {
    state.orders.unshift(order);
  }
  saveOfflineStore(state);
}

export function mergeWithOfflineProducts(base: Product[]): Product[] {
  const state = loadOfflineStore();
  const deleted = new Set(state.deletedProductIds);
  const byId = new Map<string, Product>();
  for (const p of base) {
    if (!deleted.has(p.id)) byId.set(p.id, p);
  }
  for (const p of state.products) {
    if (!deleted.has(p.id)) byId.set(p.id, p);
  }
  return Array.from(byId.values()).sort((a, b) => (a.sortOrder ?? 999) - (b.sortOrder ?? 999));
}

export function mergeWithOfflineCategories(base: Category[]): Category[] {
  const state = loadOfflineStore();
  const deleted = new Set(state.deletedCategoryIds);
  const byId = new Map<string, Category>();
  for (const c of base) {
    if (!deleted.has(c.id)) byId.set(c.id, c);
  }
  for (const c of state.categories) {
    if (!deleted.has(c.id)) byId.set(c.id, c);
  }
  return Array.from(byId.values()).sort((a, b) => (a.sortOrder ?? 99) - (b.sortOrder ?? 99));
}

export function mergeWithOfflineBanners(base: Banner[]): Banner[] {
  const state = loadOfflineStore();
  const deleted = new Set(state.deletedBannerIds);
  const byId = new Map<string, Banner>();
  for (const b of base) {
    if (!deleted.has(b.id)) byId.set(b.id, b);
  }
  for (const b of state.banners) {
    if (!deleted.has(b.id)) byId.set(b.id, b);
  }
  return Array.from(byId.values()).sort((a, b) => (a.sortOrder ?? 99) - (b.sortOrder ?? 99));
}

export function isOfflineTimeoutOrUnavailableError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return (
    msg.includes('FIRESTORE_TIMEOUT') ||
    msg.includes('the client is offline') ||
    msg.includes('unavailable') ||
    msg.includes('does not exist') ||
    msg.includes('NOT_FOUND')
  );
}

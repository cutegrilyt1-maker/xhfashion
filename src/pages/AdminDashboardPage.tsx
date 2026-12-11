import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  writeBatch,
} from 'firebase/firestore';
import {
  AlertTriangle,
  BarChart3,
  Boxes,
  CheckCircle2,
  CloudUpload,
  CreditCard,
  ExternalLink,
  FolderTree,
  Image as ImageIcon,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  Plus,
  PlusSquare,
  Settings,
  ShoppingCart,
  Sliders,
  Trash2,
  Truck,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { db, FIREBASE_PROJECT_ID, withFirestoreTimeout } from '../lib/firebase';
import {
  DEFAULT_BANNERS,
  DEFAULT_CATEGORIES,
  DEFAULT_PRODUCTS,
  DEFAULT_PUBLIC_SETTINGS,
} from '../lib/defaultData';
import {
  deleteOfflineCategory,
  deleteOfflineProduct,
  isOfflineTimeoutOrUnavailableError,
  loadOfflineStore,
  saveOfflineCategory,
  saveOfflineProduct,
} from '../lib/offlineCatalog';
import { formatBDT, getEffectivePrice, getPaymentMethodLabel, slugify } from '../lib/validation';
import { useStore } from '../context/StoreContext';
import { AdminProductForm } from '../components/admin/AdminProductForm';
import { AdminOrderModal } from '../components/admin/AdminOrderModal';
import { AdminSettingsTabs } from '../components/admin/AdminSettingsTabs';
import type { Category, CustomerRecord, CustomerTag, Order, Product } from '../types';

type AdminSection =
  | 'dashboard'
  | 'products'
  | 'add_product'
  | 'categories'
  | 'orders'
  | 'customers'
  | 'inventory'
  | 'banners'
  | 'payments'
  | 'delivery'
  | 'content'
  | 'store'
  | 'profile';

export function AdminDashboardPage() {
  const navigate = useNavigate();
  const {
    authReady,
    isAdmin,
    logoutAdmin,
    firestoreConnected,
    firestoreStatusNote,
    pendingOfflineSync,
    syncOfflineChangesToFirestore,
    allAdminProducts,
    allAdminCategories,
    allAdminBanners,
    products: storefrontProducts,
    categories: storefrontCategories,
    banners: storefrontBanners,
    settings,
    usingStarterCatalog,
    refreshStorefront,
  } = useStore();

  const [section, setSection] = useState<AdminSection>('dashboard');
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const [orders, setOrders] = useState<Order[]>([]);
  const [customerNotes, setCustomerNotes] = useState<Record<string, CustomerRecord>>({});
  const [loadingOrders, setLoadingOrders] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [syncingOffline, setSyncingOffline] = useState(false);
  const [adminError, setAdminError] = useState<string | null>(null);
  const [adminNotice, setAdminNotice] = useState<string | null>(null);

  // Product management state
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [prodSearch, setProdSearch] = useState('');
  const [prodCatFilter, setProdCatFilter] = useState('all');
  const [deleteTargetProduct, setDeleteTargetProduct] = useState<Product | null>(null);

  // Category management state
  const [catName, setCatName] = useState('');
  const [catDesc, setCatDesc] = useState('');
  const [catOrder, setCatOrder] = useState('1');
  const [editingCat, setEditingCat] = useState<Category | null>(null);
  const [deleteTargetCat, setDeleteTargetCat] = useState<Category | null>(null);

  // Order management state
  const [orderSearch, setOrderSearch] = useState('');
  const [orderStatusFilter, setOrderStatusFilter] = useState('all');
  const [orderPayFilter, setOrderPayFilter] = useState('all');
  const [orderDateFrom, setOrderDateFrom] = useState('');
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);

  // Inventory inline stock state
  const [stockDrafts, setStockDrafts] = useState<Record<string, number>>({});

  useEffect(() => {
    if (authReady && !isAdmin) {
      navigate('/admin/login', { replace: true });
    }
  }, [authReady, isAdmin, navigate]);

  const loadAdminData = useCallback(async () => {
    if (!isAdmin) return;
    const offlineOrders = loadOfflineStore().orders;
    if (!firestoreConnected) {
      setOrders(offlineOrders);
      return;
    }
    setLoadingOrders(true);
    setAdminError(null);
    try {
      const ordQ = query(collection(db, 'orders'), orderBy('createdAt', 'desc'), limit(200));
      const ordSnap = await withFirestoreTimeout(getDocs(ordQ), 6000, 'Load orders');
      const cloudOrders = ordSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Order, 'id'>) }));
      const mergedMap = new Map<string, Order>();
      for (const o of cloudOrders) mergedMap.set(o.id, o);
      for (const o of offlineOrders) mergedMap.set(o.id, o);
      setOrders(Array.from(mergedMap.values()));

      const custSnap = await withFirestoreTimeout(
        getDocs(query(collection(db, 'customers'), limit(200))),
        6000,
        'Load customers'
      );
      const map: Record<string, CustomerRecord> = {};
      custSnap.docs.forEach((d) => {
        map[d.id] = { id: d.id, ...(d.data() as Omit<CustomerRecord, 'id'>) };
      });
      setCustomerNotes(map);
    } catch (err) {
      if (offlineOrders.length > 0) {
        setOrders(offlineOrders);
      }
      if (!isOfflineTimeoutOrUnavailableError(err)) {
        const msg = err instanceof Error ? err.message : String(err);
        setAdminError(
          msg.includes('permission') || msg.includes('PERMISSION_DENIED')
            ? `Firestore permission denied on project "${FIREBASE_PROJECT_ID}". Update your Firebase Console Firestore Rules to allow admin reads/writes.`
            : `Unable to load Firestore admin records: ${msg}`
        );
      }
    } finally {
      setLoadingOrders(false);
    }
  }, [isAdmin, firestoreConnected]);

  useEffect(() => {
    if (authReady && isAdmin) {
      void loadAdminData();
    }
  }, [authReady, isAdmin, loadAdminData]);

  const activeProducts = allAdminProducts.length > 0 ? allAdminProducts : storefrontProducts;
  const activeCategories = allAdminCategories.length > 0 ? allAdminCategories : storefrontCategories;
  const activeBanners = allAdminBanners.length > 0 ? allAdminBanners : storefrontBanners;

  const handleSeedStarterCatalog = async () => {
    if (!firestoreConnected) {
      setAdminError(
        `Cloud Firestore is not enabled yet for "${FIREBASE_PROJECT_ID}". Click "Open Console" above → Firestore Database → Create database, then retry.`
      );
      return;
    }
    setSeeding(true);
    setAdminError(null);
    try {
      const batch = writeBatch(db);
      for (const cat of DEFAULT_CATEGORIES) {
        batch.set(doc(db, 'categories', cat.id), {
          name: cat.name,
          slug: cat.slug,
          description: cat.description,
          image: cat.image,
          sortOrder: cat.sortOrder,
          isActive: cat.isActive,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      for (const prod of DEFAULT_PRODUCTS) {
        batch.set(doc(db, 'products', prod.id), {
          name: prod.name,
          slug: prod.slug,
          description: prod.description,
          category: prod.category,
          price: prod.price,
          discountPrice: prod.discountPrice,
          sizes: prod.sizes,
          sizeStock: prod.sizeStock,
          colors: prod.colors,
          images: prod.images,
          stock: prod.stock,
          sku: prod.sku,
          fabric: prod.fabric,
          gsm: prod.gsm,
          sizeChartType: prod.sizeChartType,
          status: prod.status,
          isActive: prod.isActive,
          isFeatured: prod.isFeatured,
          isNewArrival: prod.isNewArrival,
          isBestSeller: prod.isBestSeller,
          isTrending: prod.isTrending,
          isSpecialOffer: prod.isSpecialOffer,
          isSeasonal: prod.isSeasonal,
          saleBadge: prod.saleBadge,
          sortOrder: prod.sortOrder,
          popularity: prod.popularity,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      for (const ban of DEFAULT_BANNERS) {
        batch.set(doc(db, 'banners', ban.id), {
          title: ban.title,
          subtitle: ban.subtitle,
          ctaLabel: ban.ctaLabel,
          ctaLink: ban.ctaLink,
          image: ban.image,
          placement: ban.placement,
          isActive: ban.isActive,
          sortOrder: ban.sortOrder,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      batch.set(doc(db, 'settings', 'public'), {
        ...DEFAULT_PUBLIC_SETTINGS,
        updatedAt: serverTimestamp(),
      });
      await withFirestoreTimeout(batch.commit(), 8000, 'Publish starter catalog');
      await refreshStorefront(true);
      setAdminNotice('Starter catalog published to Cloud Firestore.');
    } catch (err) {
      setAdminError(
        err instanceof Error ? err.message : 'Unable to publish starter catalog to Firestore.'
      );
    } finally {
      setSeeding(false);
    }
  };

  const handleSyncOfflineToCloud = async () => {
    setSyncingOffline(true);
    setAdminError(null);
    setAdminNotice(null);
    const res = await syncOfflineChangesToFirestore();
    setSyncingOffline(false);
    if (!res.ok) {
      setAdminError(res.error || 'Could not sync local changes to Cloud Firestore.');
    } else {
      setAdminNotice('All local products, edits, settings, and orders are now synced to Cloud Firestore.');
      await loadAdminData();
    }
  };

  // KPIs
  const metrics = useMemo(() => {
    const pending = orders.filter((o) => o.orderStatus === 'Pending').length;
    const confirmed = orders.filter((o) => o.orderStatus === 'Confirmed').length;
    const delivered = orders.filter((o) => o.orderStatus === 'Delivered').length;
    const cancelled = orders.filter((o) => o.orderStatus === 'Cancelled').length;
    const totalSales = orders
      .filter((o) => o.orderStatus !== 'Cancelled')
      .reduce((sum, o) => sum + (o.grandTotal || 0), 0);
    const lowStock = activeProducts.filter((p) => p.stock <= 10).length;

    return {
      totalOrders: orders.length,
      pending,
      confirmed,
      delivered,
      cancelled,
      totalProducts: activeProducts.length,
      lowStock,
      totalSales,
    };
  }, [orders, activeProducts]);

  // Filtered Products
  const filteredProducts = useMemo(() => {
    const q = prodSearch.trim().toLowerCase();
    return activeProducts.filter((p) => {
      if (prodCatFilter !== 'all' && p.category !== prodCatFilter) return false;
      if (q && !`${p.name} ${p.sku} ${p.category}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [activeProducts, prodSearch, prodCatFilter]);

  // Filtered Orders
  const filteredOrders = useMemo(() => {
    const q = orderSearch.trim().toLowerCase();
    return orders.filter((o) => {
      if (orderStatusFilter !== 'all' && o.orderStatus !== orderStatusFilter) return false;
      if (orderPayFilter !== 'all' && o.paymentMethod !== orderPayFilter) return false;
      if (orderDateFrom && o.createdAt && typeof (o.createdAt as { toDate?: () => Date }).toDate === 'function') {
        const d = (o.createdAt as { toDate: () => Date }).toDate();
        if (d < new Date(orderDateFrom)) return false;
      }
      if (q) {
        const hay = `${o.orderCode} ${o.phone} ${o.customerName}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [orders, orderSearch, orderStatusFilter, orderPayFilter, orderDateFrom]);

  // Derived Customers
  const derivedCustomers = useMemo(() => {
    const map = new Map<
      string,
      { phone: string; name: string; district: string; area: string; ordersCount: number; totalSpent: number }
    >();
    orders.forEach((o) => {
      const key = o.phone.replace(/\D/g, '') || o.phone;
      const existing = map.get(key);
      if (existing) {
        existing.ordersCount += 1;
        if (o.orderStatus !== 'Cancelled') existing.totalSpent += o.grandTotal || 0;
      } else {
        map.set(key, {
          phone: o.phone,
          name: o.customerName,
          district: o.district,
          area: o.area,
          ordersCount: 1,
          totalSpent: o.orderStatus !== 'Cancelled' ? o.grandTotal || 0 : 0,
        });
      }
    });
    return Array.from(map.entries()).map(([key, val]) => ({
      key,
      ...val,
      crm: customerNotes[key],
    }));
  }, [orders, customerNotes]);

  const handleToggleProductActive = async (prod: Product) => {
    setAdminError(null);
    const updated: Product = { ...prod, isActive: !prod.isActive };
    try {
      if (!firestoreConnected) {
        saveOfflineProduct(updated);
        await refreshStorefront(true);
        return;
      }
      const { id, ...rest } = updated;
      await withFirestoreTimeout(
        setDoc(
          doc(db, 'products', id),
          {
            ...rest,
            createdAt: prod.createdAt || serverTimestamp(),
            updatedAt: serverTimestamp(),
          },
          { merge: true }
        ),
        6000,
        'Toggle product visibility'
      );
      await refreshStorefront(true);
    } catch (err) {
      if (isOfflineTimeoutOrUnavailableError(err)) {
        saveOfflineProduct(updated);
        await refreshStorefront(true);
        return;
      }
      setAdminError(err instanceof Error ? err.message : 'Unable to update product status.');
    }
  };

  const handleConfirmDeleteProduct = async () => {
    if (!deleteTargetProduct) return;
    const targetId = deleteTargetProduct.id;
    setAdminError(null);
    try {
      if (!firestoreConnected) {
        deleteOfflineProduct(targetId);
        setDeleteTargetProduct(null);
        await refreshStorefront(true);
        return;
      }
      await withFirestoreTimeout(
        deleteDoc(doc(db, 'products', targetId)),
        6000,
        'Delete product'
      );
      deleteOfflineProduct(targetId);
      setDeleteTargetProduct(null);
      await refreshStorefront(true);
    } catch (err) {
      if (isOfflineTimeoutOrUnavailableError(err)) {
        deleteOfflineProduct(targetId);
        setDeleteTargetProduct(null);
        await refreshStorefront(true);
        return;
      }
      setAdminError(err instanceof Error ? err.message : 'Unable to delete product.');
    }
  };

  const handleSaveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!catName.trim()) return;
    setAdminError(null);
    const id = editingCat?.id || `cat-${slugify(catName)}-${Date.now().toString(36)}`;
    const localCategory: Category = {
      id,
      name: catName.trim().slice(0, 80),
      slug: slugify(catName).slice(0, 80),
      description: catDesc.trim().slice(0, 300),
      image: editingCat?.image || '',
      sortOrder: Number(catOrder) || 1,
      isActive: editingCat?.isActive ?? true,
    };
    const clearCategoryForm = () => {
      setCatName('');
      setCatDesc('');
      setCatOrder('1');
      setEditingCat(null);
    };
    try {
      if (!firestoreConnected) {
        saveOfflineCategory(localCategory);
        clearCategoryForm();
        await refreshStorefront(true);
        return;
      }
      const payload = {
        name: localCategory.name,
        slug: localCategory.slug,
        description: localCategory.description,
        image: localCategory.image,
        sortOrder: localCategory.sortOrder,
        isActive: localCategory.isActive,
        updatedAt: serverTimestamp(),
      };
      await withFirestoreTimeout(
        setDoc(
          doc(db, 'categories', id),
          editingCat ? payload : { ...payload, createdAt: serverTimestamp() },
          { merge: true }
        ),
        6000,
        'Save category'
      );
      clearCategoryForm();
      await refreshStorefront(true);
    } catch (err) {
      if (isOfflineTimeoutOrUnavailableError(err)) {
        saveOfflineCategory(localCategory);
        clearCategoryForm();
        await refreshStorefront(true);
        return;
      }
      setAdminError(err instanceof Error ? err.message : 'Unable to save category.');
    }
  };

  const handleDeleteCategory = async () => {
    if (!deleteTargetCat) return;
    const targetId = deleteTargetCat.id;
    setAdminError(null);
    try {
      if (!firestoreConnected) {
        deleteOfflineCategory(targetId);
        setDeleteTargetCat(null);
        await refreshStorefront(true);
        return;
      }
      await withFirestoreTimeout(
        deleteDoc(doc(db, 'categories', targetId)),
        6000,
        'Delete category'
      );
      deleteOfflineCategory(targetId);
      setDeleteTargetCat(null);
      await refreshStorefront(true);
    } catch (err) {
      if (isOfflineTimeoutOrUnavailableError(err)) {
        deleteOfflineCategory(targetId);
        setDeleteTargetCat(null);
        await refreshStorefront(true);
        return;
      }
      setAdminError(err instanceof Error ? err.message : 'Unable to delete category.');
    }
  };

  const handleQuickStockSave = async (prod: Product) => {
    const nextStock = stockDrafts[prod.id];
    if (typeof nextStock !== 'number' || nextStock < 0) return;
    setAdminError(null);
    const updated: Product = {
      ...prod,
      stock: nextStock,
      status: nextStock === 0 ? 'out_of_stock' : 'active',
    };
    try {
      if (!firestoreConnected) {
        saveOfflineProduct(updated);
        await refreshStorefront(true);
        return;
      }
      const { id, ...rest } = updated;
      await withFirestoreTimeout(
        setDoc(
          doc(db, 'products', id),
          {
            ...rest,
            createdAt: prod.createdAt || serverTimestamp(),
            updatedAt: serverTimestamp(),
          },
          { merge: true }
        ),
        6000,
        'Update stock'
      );
      await refreshStorefront(true);
    } catch (err) {
      if (isOfflineTimeoutOrUnavailableError(err)) {
        saveOfflineProduct(updated);
        await refreshStorefront(true);
        return;
      }
      setAdminError(err instanceof Error ? err.message : 'Unable to update stock.');
    }
  };

  const handleUpdateCustomerCrm = async (
    key: string,
    cust: { name: string; phone: string; district: string; area: string },
    tag: CustomerTag,
    notes: string
  ) => {
    const safeId = key.replace(/[^a-zA-Z0-9_-]/g, '') || 'cust';
    setAdminError(null);
    try {
      await withFirestoreTimeout(
        setDoc(doc(db, 'customers', safeId), {
          name: cust.name,
          phone: cust.phone,
          district: cust.district,
          area: cust.area,
          tag,
          notes: notes.slice(0, 1000),
          updatedAt: serverTimestamp(),
        }),
        6000,
        'Update customer CRM'
      );
      await loadAdminData();
    } catch (err) {
      setAdminError(err instanceof Error ? err.message : 'Unable to update customer record.');
    }
  };

  const handleLogout = async () => {
    await logoutAdmin();
    navigate('/admin/login', { replace: true });
  };

  if (!authReady || !isAdmin) {
    return (
      <div className="min-h-screen bg-[#FFF9FB] flex items-center justify-center text-sm text-[#6D5460]">
        Verifying admin session...
      </div>
    );
  }

  const sidebarItems: { id: AdminSection; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'products', label: 'Products', icon: Package },
    { id: 'add_product', label: 'Add New Product', icon: PlusSquare },
    { id: 'categories', label: 'Categories', icon: FolderTree },
    { id: 'orders', label: 'Orders', icon: ShoppingCart },
    { id: 'customers', label: 'Customers', icon: Users },
    { id: 'inventory', label: 'Inventory', icon: Boxes },
    { id: 'banners', label: 'Banners & Promotions', icon: ImageIcon },
    { id: 'payments', label: 'Payment Settings', icon: CreditCard },
    { id: 'delivery', label: 'Delivery Settings', icon: Truck },
    { id: 'content', label: 'Website Content', icon: Sliders },
    { id: 'store', label: 'Store Settings', icon: Settings },
    { id: 'profile', label: 'Admin Security', icon: UserCheck },
  ];

  const statusChartData = [
    { label: 'Pending', count: metrics.pending, color: '#D97706' },
    { label: 'Confirmed', count: metrics.confirmed, color: '#D6336C' },
    { label: 'Delivered', count: metrics.delivered, color: '#16A34A' },
    { label: 'Cancelled', count: metrics.cancelled, color: '#DC2626' },
  ];
  const maxChartCount = Math.max(1, ...statusChartData.map((d) => d.count));

  return (
    <div className="min-h-screen bg-[#FFF9FB] text-[#23131A] flex">
      {/* Sidebar Desktop + Mobile Drawer */}
      <aside
        className={`${
          sidebarOpen ? 'fixed inset-y-0 left-0 z-50 flex' : 'hidden'
        } lg:flex lg:w-64 lg:shrink-0 flex-col bg-[#23101A] text-[#E5D3DC] border-r border-[#D4B483]/25`}
      >
        <div className="h-16 px-5 border-b border-[#D4B483]/20 flex items-center justify-between">
          <span className="font-display text-base font-bold tracking-[0.14em] text-[#F7E7CE]">
            XH ADMIN
          </span>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="lg:hidden text-[#E5D3DC] hover:text-white"
            aria-label="Close sidebar"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto py-4 px-3 space-y-1">
          {sidebarItems.map((item) => {
            const Icon = item.icon;
            const active = section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  if (item.id === 'add_product') setEditingProduct(null);
                  setSection(item.id);
                  setSidebarOpen(false);
                }}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-semibold transition-all text-left ${
                  active
                    ? 'btn-pink-lux text-white'
                    : 'text-[#E5D3DC] hover:bg-[#351A28] hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-[#D4B483]/20 space-y-1">
          <Link
            to="/"
            className="w-full flex items-center gap-3 px-3 py-2 rounded-xl text-xs text-[#E6C89B] hover:bg-[#351A28] hover:text-white"
          >
            <ExternalLink className="w-4 h-4 shrink-0" />
            <span>View Storefront</span>
          </Link>
          <button
            type="button"
            onClick={handleLogout}
            className="w-full flex items-center gap-3 px-3 py-2 rounded-xl text-xs text-rose-300 hover:bg-[#351A28] text-left"
          >
            <LogOut className="w-4 h-4 shrink-0" />
            <span>Lock &amp; Logout</span>
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="h-16 bg-white border-b border-[#EADBCB] px-4 sm:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open admin menu"
              className="lg:hidden w-10 h-10 rounded-xl inline-flex items-center justify-center border border-[#EADBCB]"
            >
              <Menu className="w-4 h-4" />
            </button>
            <h1 className="font-display text-lg font-semibold capitalize text-[#23131A]">
              {sidebarItems.find((s) => s.id === section)?.label}
            </h1>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => {
                setEditingProduct(null);
                setSection('add_product');
              }}
              className="btn-pink-lux h-10 px-4 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Product</span>
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-8 max-w-[1320px] w-full mx-auto space-y-6">
          {!firestoreConnected && (
            <div className="rounded-2xl bg-amber-50 border border-amber-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs text-amber-900">
              <div className="flex items-start gap-3">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
                <div className="space-y-1">
                  <p className="font-semibold">
                    Firebase Cloud Firestore Setup Needed ({FIREBASE_PROJECT_ID})
                  </p>
                  <p>
                    {firestoreStatusNote ||
                      `Open Firebase Console for "${FIREBASE_PROJECT_ID}" → Firestore Database → Create database (enable Cloud Firestore) to sync across all customer phones.`}
                  </p>
                  <p className="text-amber-800/90">
                    Products and edits you publish right now are saved in this browser and will stay after refresh.
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0 pl-7 sm:pl-0">
                <a
                  href={`https://console.firebase.google.com/project/${FIREBASE_PROJECT_ID}/firestore`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3.5 py-2 rounded-xl bg-amber-900 text-white font-semibold hover:bg-amber-800 transition-colors inline-flex items-center gap-1.5"
                >
                  <span>Open Console</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
                <button
                  type="button"
                  onClick={() => void refreshStorefront(true)}
                  className="px-3.5 py-2 rounded-xl bg-white border border-amber-300 text-amber-900 font-semibold hover:bg-amber-100 transition-colors"
                >
                  Retry
                </button>
              </div>
            </div>
          )}

          {firestoreConnected && pendingOfflineSync && (
            <div className="rounded-2xl bg-[#FFF4F7] border border-[#F5C2D4] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs text-[#23131A]">
              <div className="flex items-start gap-3">
                <CloudUpload className="w-4 h-4 shrink-0 mt-0.5 text-[#D6336C]" />
                <div className="space-y-0.5">
                  <p className="font-semibold">Local Storefront Changes Ready to Sync</p>
                  <p className="text-[#6D5460]">
                    You have products, categories, settings, or orders saved locally in this browser. Sync them to Cloud Firestore so all customer devices see them.
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={syncingOffline}
                onClick={handleSyncOfflineToCloud}
                className="btn-pink-lux px-4 h-10 rounded-xl text-xs font-semibold shrink-0 disabled:opacity-50"
              >
                {syncingOffline ? 'Syncing to Cloud...' : 'Sync Local Changes to Firestore'}
              </button>
            </div>
          )}

          {adminNotice && (
            <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-4 flex items-start justify-between gap-3 text-xs text-emerald-900">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-700" />
                <span>{adminNotice}</span>
              </div>
              <button
                type="button"
                onClick={() => setAdminNotice(null)}
                className="font-semibold underline shrink-0"
              >
                Dismiss
              </button>
            </div>
          )}

          {adminError && (
            <div className="rounded-2xl bg-rose-50 border border-rose-200 p-4 flex items-start justify-between gap-3 text-xs text-rose-800">
              <span>{adminError}</span>
              <button
                type="button"
                onClick={() => setAdminError(null)}
                className="font-semibold underline shrink-0"
              >
                Dismiss
              </button>
            </div>
          )}

          {usingStarterCatalog && firestoreConnected && (
            <div className="rounded-2xl bg-white border border-[#EADBCB] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="text-xs space-y-0.5">
                <p className="font-semibold text-[#23131A]">
                  Initialize Live Firestore Catalog
                </p>
                <p className="text-[#6D5460]">
                  Your Firestore collections are currently empty. Publish the starter 10 products, 14 categories, banners, and settings to Firestore.
                </p>
              </div>
              <button
                type="button"
                disabled={seeding}
                onClick={handleSeedStarterCatalog}
                className="btn-pink-lux px-4 h-10 rounded-xl text-xs font-semibold shrink-0 disabled:opacity-50"
              >
                {seeding ? 'Publishing...' : 'Publish Starter Catalog'}
              </button>
            </div>
          )}

          {/* 1. DASHBOARD OVERVIEW */}
          {section === 'dashboard' && (
            <div className="space-y-6">
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                {[
                  { label: 'Total Sales', value: formatBDT(metrics.totalSales) },
                  { label: 'Total Orders', value: String(metrics.totalOrders) },
                  { label: 'Pending Orders', value: String(metrics.pending) },
                  { label: 'Confirmed Orders', value: String(metrics.confirmed) },
                  { label: 'Delivered Orders', value: String(metrics.delivered) },
                  { label: 'Cancelled Orders', value: String(metrics.cancelled) },
                  { label: 'Total Products', value: String(metrics.totalProducts) },
                  { label: 'Low Stock Products', value: String(metrics.lowStock) },
                ].map((kpi) => (
                  <div key={kpi.label} className="rounded-2xl bg-white border border-[#EADBCB] p-5">
                    <p className="text-xs text-[#7E6370] mb-1">{kpi.label}</p>
                    <p className="font-display text-2xl font-bold font-mono tabular-nums text-[#23131A]">
                      {kpi.value}
                    </p>
                  </div>
                ))}
              </div>

              <div className="rounded-2xl bg-white border border-[#EADBCB] p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <BarChart3 className="w-4 h-4 text-[#D6336C]" />
                    <h2 className="font-display text-base font-semibold">Order Status Breakdown</h2>
                  </div>
                  <span className="text-xs text-[#7E6370] font-mono">
                    {orders.length} total orders
                  </span>
                </div>
                <div className="space-y-3 pt-2">
                  {statusChartData.map((row) => (
                    <div key={row.label} className="grid grid-cols-[90px_1fr_50px] items-center gap-3 text-xs">
                      <span className="font-medium text-[#5A424D]">{row.label}</span>
                      <div className="h-6 rounded-lg bg-[#FFF4F7] overflow-hidden">
                        <div
                          className="h-full transition-all duration-300"
                          style={{
                            width: `${(row.count / maxChartCount) * 100}%`,
                            backgroundColor: row.color,
                          }}
                        />
                      </div>
                      <span className="text-right font-mono tabular-nums font-semibold">
                        {row.count}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* 2. PRODUCTS LIST */}
          {section === 'products' && (
            <div className="rounded-2xl bg-white border border-[#EADBCB] p-6 space-y-5">
              <div className="flex flex-col sm:flex-row gap-3 justify-between">
                <input
                  type="search"
                  value={prodSearch}
                  onChange={(e) => setProdSearch(e.target.value)}
                  placeholder="Search by product name or SKU..."
                  className="h-11 px-3.5 rounded-xl border border-[#EADBCB] text-sm sm:w-72 focus:outline-none focus:border-[#D6336C]"
                />
                <select
                  value={prodCatFilter}
                  onChange={(e) => setProdCatFilter(e.target.value)}
                  className="h-11 px-3 rounded-xl border border-[#EADBCB] bg-white text-sm"
                >
                  <option value="all">All Categories</option>
                  {activeCategories.map((c) => (
                    <option key={c.id} value={c.name}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-[#EADBCB] text-[#B08855] uppercase tracking-wider">
                      <th className="py-3 pr-4">Product</th>
                      <th className="py-3 pr-4">Category</th>
                      <th className="py-3 pr-4">Price</th>
                      <th className="py-3 pr-4">Stock</th>
                      <th className="py-3 pr-4">Active</th>
                      <th className="py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F4E6EC]">
                    {filteredProducts.map((p) => (
                      <tr key={p.id} className="hover:bg-[#FFF9FB]">
                        <td className="py-3 pr-4">
                          <div className="flex items-center gap-3">
                            <img
                              src={p.images[0]}
                              alt={p.name}
                              referrerPolicy="no-referrer"
                              className="w-10 h-12 rounded-lg object-cover bg-[#FFF4F7] border border-[#EADBCB] shrink-0"
                            />
                            <div>
                              <p className="font-semibold text-[#23131A]">{p.name}</p>
                              <p className="font-mono text-[#7E6370]">{p.sku}</p>
                            </div>
                          </div>
                        </td>
                        <td className="py-3 pr-4 text-[#5A424D]">{p.category}</td>
                        <td className="py-3 pr-4 font-mono tabular-nums font-semibold text-[#D6336C]">
                          {formatBDT(getEffectivePrice(p.price, p.discountPrice))}
                        </td>
                        <td className="py-3 pr-4 font-mono tabular-nums">
                          <span className={p.stock <= 10 ? 'text-amber-700 font-bold' : ''}>
                            {p.stock}
                          </span>
                        </td>
                        <td className="py-3 pr-4">
                          <button
                            type="button"
                            onClick={() => handleToggleProductActive(p)}
                            disabled={usingStarterCatalog}
                            className={`px-3 py-1 rounded-lg border text-[11px] font-semibold ${
                              p.isActive
                                ? 'btn-pink-lux'
                                : 'bg-white text-[#7E6370] border-[#EADBCB]'
                            }`}
                          >
                            {p.isActive ? 'Active' : 'Hidden'}
                          </button>
                        </td>
                        <td className="py-3 text-right space-x-2 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingProduct(p);
                              setSection('add_product');
                            }}
                            className="px-3 py-1.5 rounded-lg border border-[#EADBCB] hover:border-[#D6336C] hover:text-[#D6336C] font-medium"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            disabled={usingStarterCatalog}
                            onClick={() => setDeleteTargetProduct(p)}
                            className="px-3 py-1.5 rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50 disabled:opacity-40 font-medium"
                          >
                            Delete
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* 3. ADD / EDIT PRODUCT */}
          {section === 'add_product' && (
            <AdminProductForm
              initialProduct={editingProduct}
              categories={activeCategories}
              onSaved={async (info) => {
                await refreshStorefront(true);
                setEditingProduct(null);
                setSection('products');
                setAdminError(null);
                setAdminNotice(
                  info?.savedMode === 'offline'
                    ? 'Product saved & published to your storefront on this browser! It will stay saved after refresh. Create the (default) Firestore database in Firebase Console when ready to sync across all customer phones.'
                    : 'Product published live to Cloud Firestore and is now visible on your storefront!'
                );
              }}
              onCancel={() => {
                setEditingProduct(null);
                setSection('products');
              }}
            />
          )}

          {/* 4. CATEGORIES */}
          {section === 'categories' && (
            <div className="grid grid-cols-1 lg:grid-cols-[360px_1fr] gap-6 items-start">
              <form onSubmit={handleSaveCategory} className="rounded-2xl bg-white border border-[#EADBCB] p-6 space-y-4">
                <h2 className="font-display text-lg font-semibold text-[#23131A]">
                  {editingCat ? 'Edit Category' : 'Add Category'}
                </h2>
                <div>
                  <label className="block text-xs font-semibold text-[#5A424D] mb-1">Category Name *</label>
                  <input
                    type="text"
                    required
                    value={catName}
                    onChange={(e) => setCatName(e.target.value)}
                    className="w-full h-11 px-3 rounded-xl border border-[#EADBCB] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#5A424D] mb-1">Description</label>
                  <input
                    type="text"
                    value={catDesc}
                    onChange={(e) => setCatDesc(e.target.value)}
                    className="w-full h-11 px-3 rounded-xl border border-[#EADBCB] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#5A424D] mb-1">Display Order</label>
                  <input
                    type="number"
                    value={catOrder}
                    onChange={(e) => setCatOrder(e.target.value)}
                    className="w-full h-11 px-3 rounded-xl border border-[#EADBCB] text-sm font-mono"
                  />
                </div>
                <div className="flex gap-2">
                  <button
                    type="submit"
                    className="btn-pink-lux flex-1 h-11 rounded-xl text-xs font-semibold"
                  >
                    {editingCat ? 'Update Category' : 'Create Category'}
                  </button>
                  {editingCat && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingCat(null);
                        setCatName('');
                        setCatDesc('');
                      }}
                      className="btn-gold-lux px-4 h-11 rounded-xl text-xs font-semibold"
                    >
                      Cancel
                    </button>
                  )}
                </div>
              </form>

              <div className="rounded-2xl bg-white border border-[#EADBCB] p-6">
                <h2 className="font-display text-lg font-semibold mb-4 text-[#23131A]">
                  Categories ({activeCategories.length})
                </h2>
                <div className="divide-y divide-[#F4E6EC]">
                  {activeCategories.map((c) => (
                    <div key={c.id} className="py-3 flex items-center justify-between gap-4 text-xs">
                      <div>
                        <p className="font-semibold text-sm text-[#23131A]">
                          {c.sortOrder}. {c.name}
                        </p>
                        <p className="text-[#7E6370]">
                          /{c.slug} · {c.description}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingCat(c);
                            setCatName(c.name);
                            setCatDesc(c.description);
                            setCatOrder(String(c.sortOrder));
                          }}
                          className="px-3 py-1.5 rounded-lg border border-[#EADBCB] hover:border-[#D6336C]"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          disabled={usingStarterCatalog}
                          onClick={() => setDeleteTargetCat(c)}
                          className="p-1.5 text-[#9A7E8B] hover:text-rose-600 disabled:opacity-40"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* 5. ORDERS */}
          {section === 'orders' && (
            <div className="rounded-2xl bg-white border border-[#EADBCB] p-6 space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <input
                  type="search"
                  value={orderSearch}
                  onChange={(e) => setOrderSearch(e.target.value)}
                  placeholder="Search Order ID, phone, name..."
                  className="h-11 px-3.5 rounded-xl border border-[#EADBCB] text-sm"
                />
                <select
                  value={orderStatusFilter}
                  onChange={(e) => setOrderStatusFilter(e.target.value)}
                  className="h-11 px-3 rounded-xl border border-[#EADBCB] bg-white text-sm"
                >
                  <option value="all">All Order Statuses</option>
                  <option value="Pending">Pending</option>
                  <option value="Confirmed">Confirmed</option>
                  <option value="Processing">Processing</option>
                  <option value="Shipped">Shipped</option>
                  <option value="Delivered">Delivered</option>
                  <option value="Cancelled">Cancelled</option>
                </select>
                <select
                  value={orderPayFilter}
                  onChange={(e) => setOrderPayFilter(e.target.value)}
                  className="h-11 px-3 rounded-xl border border-[#EADBCB] bg-white text-sm"
                >
                  <option value="all">All Payment Methods</option>
                  <option value="cod">COD</option>
                  <option value="bkash">bKash</option>
                  <option value="nagad">Nagad</option>
                  <option value="dbbl">Dutch-Bangla Bank</option>
                </select>
                <input
                  type="date"
                  value={orderDateFrom}
                  onChange={(e) => setOrderDateFrom(e.target.value)}
                  aria-label="Filter orders from date"
                  className="h-11 px-3 rounded-xl border border-[#EADBCB] text-sm"
                />
              </div>

              {loadingOrders ? (
                <p className="text-xs text-[#7E6370] py-8 text-center">Loading orders from Firestore...</p>
              ) : filteredOrders.length === 0 ? (
                <p className="text-xs text-[#7E6370] py-8 text-center">
                  No orders found matching these filters.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="border-b border-[#EADBCB] text-[#B08855] uppercase tracking-wider">
                        <th className="py-3 pr-4">Order ID</th>
                        <th className="py-3 pr-4">Customer</th>
                        <th className="py-3 pr-4">Payment</th>
                        <th className="py-3 pr-4">Total</th>
                        <th className="py-3 pr-4">Status</th>
                        <th className="py-3 text-right">Manage</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F4E6EC]">
                      {filteredOrders.map((o) => (
                        <tr key={o.id} className="hover:bg-[#FFF9FB]">
                          <td className="py-3 pr-4 font-mono font-semibold text-[#23131A]">
                            {o.orderCode}
                          </td>
                          <td className="py-3 pr-4">
                            <p className="font-medium">{o.customerName}</p>
                            <p className="text-[#7E6370] font-mono">{o.phone}</p>
                          </td>
                          <td className="py-3 pr-4 space-y-1">
                            <p className="font-semibold text-[#23131A]">
                              {getPaymentMethodLabel(o.paymentMethod)}
                            </p>
                            {o.transactionId && (
                              <p className="text-[11px] font-mono text-[#6D5460]">
                                Ref: {o.transactionId}
                              </p>
                            )}
                            <span
                              className={`inline-block px-2 py-0.5 rounded-md text-[10px] font-semibold ${
                                o.paymentStatus === 'Verified'
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : o.paymentStatus === 'Rejected' || o.paymentStatus === 'Failed'
                                    ? 'bg-rose-100 text-rose-800'
                                    : o.paymentStatus === 'Pending Verification'
                                      ? 'bg-amber-100 text-amber-900'
                                      : 'bg-neutral-100 text-neutral-700'
                              }`}
                            >
                              {o.paymentStatus}
                            </span>
                          </td>
                          <td className="py-3 pr-4 font-mono tabular-nums font-semibold text-[#D6336C]">
                            {formatBDT(o.grandTotal)}
                          </td>
                          <td className="py-3 pr-4 font-medium">{o.orderStatus}</td>
                          <td className="py-3 text-right">
                            <button
                              type="button"
                              onClick={() => setSelectedOrder(o)}
                              className="btn-pink-lux px-3.5 py-1.5 rounded-lg text-xs font-semibold"
                            >
                              View / Update
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* 6. CUSTOMERS */}
          {section === 'customers' && (
            <div className="rounded-2xl bg-white border border-[#EADBCB] p-6 space-y-4">
              <h2 className="font-display text-lg font-semibold text-[#23131A]">
                Customer Directory ({derivedCustomers.length})
              </h2>
              {derivedCustomers.length === 0 ? (
                <p className="text-xs text-[#7E6370] py-8 text-center">
                  Customers will appear automatically once orders are placed.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="border-b border-[#EADBCB] text-[#B08855] uppercase tracking-wider">
                        <th className="py-3 pr-4">Name &amp; Phone</th>
                        <th className="py-3 pr-4">Location</th>
                        <th className="py-3 pr-4">Orders</th>
                        <th className="py-3 pr-4">Total Spent</th>
                        <th className="py-3 pr-4">Segment Tag</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F4E6EC]">
                      {derivedCustomers.map((c) => (
                        <tr key={c.key}>
                          <td className="py-3 pr-4">
                            <p className="font-semibold text-[#23131A]">{c.name}</p>
                            <p className="font-mono text-[#7E6370]">{c.phone}</p>
                          </td>
                          <td className="py-3 pr-4 text-[#5A424D]">
                            {c.area}, {c.district}
                          </td>
                          <td className="py-3 pr-4 font-mono tabular-nums">{c.ordersCount}</td>
                          <td className="py-3 pr-4 font-mono tabular-nums font-semibold text-[#D6336C]">
                            {formatBDT(c.totalSpent)}
                          </td>
                          <td className="py-3 pr-4">
                            <select
                              value={c.crm?.tag || 'Standard'}
                              onChange={(e) =>
                                handleUpdateCustomerCrm(
                                  c.key,
                                  c,
                                  e.target.value as CustomerTag,
                                  c.crm?.notes || ''
                                )
                              }
                              className="h-9 px-2.5 rounded-lg border border-[#EADBCB] bg-white text-xs"
                            >
                              <option value="Standard">Standard</option>
                              <option value="VIP">VIP</option>
                              <option value="Repeat">Repeat</option>
                              <option value="Flagged">Flagged</option>
                            </select>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* 7. INVENTORY */}
          {section === 'inventory' && (
            <div className="rounded-2xl bg-white border border-[#EADBCB] p-6 space-y-4">
              <h2 className="font-display text-lg font-semibold text-[#23131A]">Inventory Control</h2>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-[#EADBCB] text-[#B08855] uppercase tracking-wider">
                      <th className="py-3 pr-4">Product</th>
                      <th className="py-3 pr-4">SKU</th>
                      <th className="py-3 pr-4">Current Stock</th>
                      <th className="py-3 pr-4">Update Stock</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F4E6EC]">
                    {activeProducts.map((p) => (
                      <tr key={p.id}>
                        <td className="py-3 pr-4 font-medium">{p.name}</td>
                        <td className="py-3 pr-4 font-mono text-[#7E6370]">{p.sku}</td>
                        <td className="py-3 pr-4 font-mono tabular-nums">
                          <span className={p.stock <= 10 ? 'text-rose-600 font-bold' : ''}>
                            {p.stock} units
                          </span>
                        </td>
                        <td className="py-3 pr-4">
                          <div className="flex items-center gap-2">
                            <input
                              type="number"
                              min={0}
                              value={stockDrafts[p.id] ?? p.stock}
                              onChange={(e) =>
                                setStockDrafts((prev) => ({
                                  ...prev,
                                  [p.id]: Math.max(0, Number(e.target.value) || 0),
                                }))
                              }
                              className="w-20 h-9 px-2 rounded-lg border border-[#EADBCB] font-mono"
                            />
                            <button
                              type="button"
                              disabled={usingStarterCatalog}
                              onClick={() => handleQuickStockSave(p)}
                              className="btn-pink-lux h-9 px-3.5 rounded-lg font-semibold disabled:opacity-40"
                            >
                              Save
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* 8–13. SETTINGS & BANNERS */}
          {(section === 'banners' ||
            section === 'payments' ||
            section === 'delivery' ||
            section === 'content' ||
            section === 'store' ||
            section === 'profile') && (
            <AdminSettingsTabs
              key={section}
              section={section}
              settings={settings}
              banners={activeBanners}
              onRefresh={() => refreshStorefront(true)}
              onSeedStarterCatalog={handleSeedStarterCatalog}
              seeding={seeding}
            />
          )}
        </main>
      </div>

      {selectedOrder && (
        <AdminOrderModal
          order={selectedOrder}
          onClose={() => setSelectedOrder(null)}
          onUpdated={async () => {
            await loadAdminData();
            await refreshStorefront(true);
          }}
        />
      )}

      {deleteTargetProduct && (
        <div className="fixed inset-0 z-50 bg-[#23131A]/50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <div className="rounded-2xl bg-white border border-[#EADBCB] max-w-sm w-full p-6 space-y-4">
            <h3 className="font-display text-lg font-semibold">Delete Product?</h3>
            <p className="text-xs text-[#6D5460]">
              Permanently remove <strong>{deleteTargetProduct.name}</strong> from Firestore? This cannot be undone.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTargetProduct(null)}
                className="btn-gold-lux px-4 py-2 rounded-xl text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDeleteProduct}
                className="px-4 py-2 rounded-xl bg-rose-600 text-white text-xs font-semibold hover:bg-rose-700"
              >
                Confirm Delete
              </button>
            </div>
          </div>
        </div>
      )}

      {deleteTargetCat && (
        <div className="fixed inset-0 z-50 bg-[#23131A]/50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <div className="rounded-2xl bg-white border border-[#EADBCB] max-w-sm w-full p-6 space-y-4">
            <h3 className="font-display text-lg font-semibold">Delete Category?</h3>
            <p className="text-xs text-[#6D5460]">
              Permanently remove category <strong>{deleteTargetCat.name}</strong>?
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTargetCat(null)}
                className="btn-gold-lux px-4 py-2 rounded-xl text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDeleteCategory}
                className="px-4 py-2 rounded-xl bg-rose-600 text-white text-xs font-semibold hover:bg-rose-700"
              >
                Confirm Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

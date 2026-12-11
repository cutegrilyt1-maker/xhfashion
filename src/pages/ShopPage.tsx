import { useEffect, useMemo, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { SlidersHorizontal, X } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { ProductCard } from '../components/ProductCard';
import { SafeImage } from '../components/SafeImage';
import { getEffectivePrice } from '../lib/validation';

type SortOption = 'newest' | 'price_asc' | 'price_desc' | 'popular';

export function ShopPage() {
  const { slug } = useParams<{ slug?: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const { products, categories, loadingStore } = useStore();

  const initialSearch = searchParams.get('q') || '';
  const segment = searchParams.get('segment') || '';

  const [searchTerm, setSearchTerm] = useState(initialSearch);
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [selectedSize, setSelectedSize] = useState<string>('all');
  const [selectedColor, setSelectedColor] = useState<string>('all');
  const [maxPrice, setMaxPrice] = useState<number>(10000);
  const [sortBy, setSortBy] = useState<SortOption>('newest');
  const [page, setPage] = useState(1);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  const pageSize = 12;

  useEffect(() => {
    setSearchTerm(searchParams.get('q') || '');
  }, [searchParams]);

  useEffect(() => {
    if (!slug) {
      setSelectedCategory('all');
    } else {
      const matched = categories.find((c) => c.slug === slug);
      setSelectedCategory(matched ? matched.name : slug);
    }
    setPage(1);
  }, [slug, categories]);

  const allSizes = useMemo(() => {
    const set = new Set<string>();
    products.forEach((p) => p.sizes.forEach((s) => set.add(s)));
    return Array.from(set);
  }, [products]);

  const allColors = useMemo(() => {
    const set = new Set<string>();
    products.forEach((p) => p.colors.forEach((c) => set.add(c)));
    return Array.from(set);
  }, [products]);

  const filteredProducts = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();

    const list = products.filter((p) => {
      if (segment === 'men' && p.category === "Women's Fashion") return false;

      if (selectedCategory !== 'all') {
        if (selectedCategory === 'New Arrivals' || slug === 'new-arrivals') {
          if (!p.isNewArrival) return false;
        } else if (selectedCategory === 'Special Offers' || slug === 'special-offers') {
          if (!p.isSpecialOffer && !(p.discountPrice > 0 && p.discountPrice < p.price)) return false;
        } else if (p.category.toLowerCase() !== selectedCategory.toLowerCase()) {
          return false;
        }
      }

      if (q) {
        const hay = `${p.name} ${p.category} ${p.description} ${p.sku} ${p.fabric}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }

      if (selectedSize !== 'all' && !p.sizes.includes(selectedSize)) return false;
      if (selectedColor !== 'all' && !p.colors.includes(selectedColor)) return false;

      const effPrice = getEffectivePrice(p.price, p.discountPrice);
      if (effPrice > maxPrice) return false;

      return true;
    });

    const sorted = [...list];
    if (sortBy === 'price_asc') {
      sorted.sort((a, b) => getEffectivePrice(a.price, a.discountPrice) - getEffectivePrice(b.price, b.discountPrice));
    } else if (sortBy === 'price_desc') {
      sorted.sort((a, b) => getEffectivePrice(b.price, b.discountPrice) - getEffectivePrice(a.price, a.discountPrice));
    } else if (sortBy === 'popular') {
      sorted.sort((a, b) => (b.popularity || 0) - (a.popularity || 0));
    } else {
      sorted.sort((a, b) => (a.sortOrder || 999) - (b.sortOrder || 999));
    }
    return sorted;
  }, [products, segment, selectedCategory, slug, searchTerm, selectedSize, selectedColor, maxPrice, sortBy]);

  const totalPages = Math.max(1, Math.ceil(filteredProducts.length / pageSize));
  const paginatedProducts = filteredProducts.slice((page - 1) * pageSize, page * pageSize);

  const activeHeading =
    selectedCategory !== 'all'
      ? selectedCategory
      : segment === 'men'
        ? "Men's Collection"
        : 'All Collections';

  const resetFilters = () => {
    setSearchTerm('');
    setSelectedCategory('all');
    setSelectedSize('all');
    setSelectedColor('all');
    setMaxPrice(10000);
    setSortBy('newest');
    setPage(1);
    setSearchParams({});
  };

  return (
    <main className="bg-[#FFF9FB] min-h-screen py-8 sm:py-10">
      <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8">
        {/* Header Bar */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-6 border-b border-[#EADBCB]">
          <div>
            <p className="text-xs uppercase tracking-[0.18em] text-[#B08855] font-semibold mb-1">
              XH FASHION Catalog
            </p>
            <h1 className="font-display text-3xl font-semibold tracking-tight text-[#23131A]">
              {activeHeading}
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <span className="text-xs text-[#7E6370] font-mono tabular-nums">
              {filteredProducts.length} items
            </span>

            <label htmlFor="shop-sort" className="sr-only">
              Sort products
            </label>
            <select
              id="shop-sort"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortOption)}
              className="h-11 px-3.5 rounded-xl bg-white border border-[#EADBCB] text-xs font-semibold text-[#23131A] focus:outline-none focus:border-[#D6336C]"
            >
              <option value="newest">Sort: Newest</option>
              <option value="popular">Sort: Popularity</option>
              <option value="price_asc">Price: Low to High</option>
              <option value="price_desc">Price: High to Low</option>
            </select>

            <button
              type="button"
              onClick={() => setMobileFiltersOpen(!mobileFiltersOpen)}
              className="btn-gold-lux lg:hidden h-11 px-4 rounded-xl text-xs font-semibold inline-flex items-center gap-2"
            >
              <SlidersHorizontal className="w-3.5 h-3.5 text-[#D6336C]" aria-hidden="true" />
              <span>Filters</span>
            </button>
          </div>
        </div>

        {/* Visual Category Quick-Switch Ribbon */}
        <div className="flex items-center gap-2.5 overflow-x-auto scrollbar-none py-5 border-b border-[#F2E4D9]">
          <Link
            to="/shop"
            className={`h-11 px-4 rounded-xl text-xs font-semibold inline-flex items-center gap-2 whitespace-nowrap shrink-0 transition-all ${
              selectedCategory === 'all'
                ? 'btn-pink-lux'
                : 'bg-white border border-[#EADBCB] text-[#23131A] hover:border-[#D6336C] hover:text-[#D6336C]'
            }`}
          >
            <span>All Pieces</span>
          </Link>
          {categories.map((c) => {
            const active = selectedCategory.toLowerCase() === c.name.toLowerCase();
            return (
              <Link
                key={c.id}
                to={`/category/${c.slug}`}
                className={`h-11 pl-1.5 pr-3.5 rounded-xl text-xs font-semibold inline-flex items-center gap-2 whitespace-nowrap shrink-0 transition-all ${
                  active
                    ? 'btn-pink-lux'
                    : 'bg-white border border-[#EADBCB] text-[#23131A] hover:border-[#D6336C] hover:bg-[#FFF5F8]'
                }`}
              >
                <span className="w-8 h-8 rounded-lg overflow-hidden border border-[#EADBCB] shrink-0 bg-[#FFF4F7]">
                  <SafeImage src={c.image} alt={c.name} className="w-full h-full object-cover" />
                </span>
                <span>{c.name}</span>
              </Link>
            );
          })}
        </div>

        <div className="pt-8 grid grid-cols-1 lg:grid-cols-[260px_1fr] gap-8 lg:gap-10 items-start">
          {/* Sidebar Filters */}
          <aside
            className={`${
              mobileFiltersOpen ? 'block' : 'hidden'
            } lg:block rounded-2xl bg-white border border-[#EADBCB] p-6 space-y-6`}
          >
            <div className="flex items-center justify-between">
              <h2 className="text-xs uppercase tracking-[0.16em] font-semibold text-[#B08855]">
                Filter Catalog
              </h2>
              <button
                type="button"
                onClick={resetFilters}
                className="text-xs text-[#D6336C] hover:underline font-medium"
              >
                Reset
              </button>
            </div>

            <div>
              <label htmlFor="filter-search" className="block text-xs font-medium text-[#5A424D] mb-1.5">
                Search
              </label>
              <input
                id="filter-search"
                type="search"
                value={searchTerm}
                onChange={(e) => {
                  setSearchTerm(e.target.value);
                  setPage(1);
                }}
                placeholder="Product, SKU, fabric..."
                className="w-full h-11 px-3.5 rounded-xl border border-[#EADBCB] text-base sm:text-sm focus:outline-none focus:border-[#D6336C]"
              />
            </div>

            <div>
              <label htmlFor="filter-category" className="block text-xs font-medium text-[#5A424D] mb-1.5">
                Category
              </label>
              <select
                id="filter-category"
                value={selectedCategory}
                onChange={(e) => {
                  setSelectedCategory(e.target.value);
                  setPage(1);
                }}
                className="w-full h-11 px-3 rounded-xl border border-[#EADBCB] text-sm bg-white focus:outline-none focus:border-[#D6336C]"
              >
                <option value="all">All Categories</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.name}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="filter-size" className="block text-xs font-medium text-[#5A424D] mb-1.5">
                Size
              </label>
              <select
                id="filter-size"
                value={selectedSize}
                onChange={(e) => {
                  setSelectedSize(e.target.value);
                  setPage(1);
                }}
                className="w-full h-11 px-3 rounded-xl border border-[#EADBCB] text-sm bg-white focus:outline-none focus:border-[#D6336C]"
              >
                <option value="all">All Sizes</option>
                {allSizes.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="filter-color" className="block text-xs font-medium text-[#5A424D] mb-1.5">
                Color
              </label>
              <select
                id="filter-color"
                value={selectedColor}
                onChange={(e) => {
                  setSelectedColor(e.target.value);
                  setPage(1);
                }}
                className="w-full h-11 px-3 rounded-xl border border-[#EADBCB] text-sm bg-white focus:outline-none focus:border-[#D6336C]"
              >
                <option value="all">All Colors</option>
                {allColors.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <div className="flex justify-between text-xs font-medium text-[#5A424D] mb-1.5">
                <label htmlFor="filter-price">Max Price</label>
                <span className="font-mono tabular-nums text-[#D6336C] font-semibold">
                  ৳{maxPrice.toLocaleString()}
                </span>
              </div>
              <input
                id="filter-price"
                type="range"
                min={500}
                max={10000}
                step={100}
                value={maxPrice}
                onChange={(e) => {
                  setMaxPrice(Number(e.target.value));
                  setPage(1);
                }}
                className="w-full accent-[#D6336C]"
              />
            </div>

            <button
              type="button"
              onClick={() => setMobileFiltersOpen(false)}
              className="btn-pink-lux lg:hidden w-full h-11 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Apply Filters</span>
            </button>
          </aside>

          {/* Product Grid */}
          <div>
            {loadingStore ? (
              <div className="grid grid-cols-2 md:grid-cols-3 gap-5 sm:gap-6">
                {Array.from({ length: 6 }).map((_, i) => (
                  <div key={i} className="animate-pulse space-y-3">
                    <div className="aspect-[4/5] rounded-2xl bg-[#F8E7EE]" />
                    <div className="h-3 w-20 rounded bg-[#F8E7EE]" />
                    <div className="h-4 w-3/4 rounded bg-[#F8E7EE]" />
                  </div>
                ))}
              </div>
            ) : paginatedProducts.length === 0 ? (
              <div className="rounded-2xl bg-white border border-[#EADBCB] p-12 text-center">
                <h2 className="font-display text-xl font-semibold mb-2">No matching products</h2>
                <p className="text-sm text-[#6D5460] mb-6">
                  Try clearing one or more filters or browsing all collections.
                </p>
                <button
                  type="button"
                  onClick={resetFilters}
                  className="btn-pink-lux px-6 h-11 rounded-xl text-sm font-semibold"
                >
                  Clear All Filters
                </button>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-2 md:grid-cols-3 gap-x-4 gap-y-9 sm:gap-x-6 sm:gap-y-10">
                  {paginatedProducts.map((p) => (
                    <ProductCard key={p.id} product={p} />
                  ))}
                </div>

                {totalPages > 1 && (
                  <div className="mt-12 flex items-center justify-center gap-2">
                    <button
                      type="button"
                      disabled={page <= 1}
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                      className="btn-gold-lux px-4 h-10 rounded-xl text-xs font-semibold disabled:opacity-40"
                    >
                      Previous
                    </button>
                    <span className="px-4 py-2 text-xs font-mono tabular-nums text-[#6D5460]">
                      Page {page} of {totalPages}
                    </span>
                    <button
                      type="button"
                      disabled={page >= totalPages}
                      onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                      className="btn-gold-lux px-4 h-10 rounded-xl text-xs font-semibold disabled:opacity-40"
                    >
                      Next
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </main>
  );
}

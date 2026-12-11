import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, ChevronDown, Menu, Search, ShoppingBag, X } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { SafeImage } from './SafeImage';

export function Navbar() {
  const navigate = useNavigate();
  const { settings, categories, cartCount, setCartDrawerOpen, searchOpen, setSearchOpen } = useStore();
  const [announcementVisible, setAnnouncementVisible] = useState(true);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [categoriesMenuOpen, setCategoriesMenuOpen] = useState(false);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchQuery.trim();
    setSearchOpen(false);
    setMobileMenuOpen(false);
    navigate(q ? `/shop?q=${encodeURIComponent(q)}` : '/shop');
  };

  return (
    <div className="sticky top-0 z-40 bg-white/95 backdrop-blur-md">
      {announcementVisible && settings.announcementText && (
        <div className="bg-[#2B121E] text-[#F6E6CF] text-[11px] sm:text-xs py-1.5 px-4 flex items-center justify-between gap-3 border-b border-[#D4B483]/25">
          <span className="w-4 shrink-0" aria-hidden="true" />
          <p className="text-center truncate font-medium tracking-wide">
            {settings.announcementText}
          </p>
          <button
            type="button"
            onClick={() => setAnnouncementVisible(false)}
            aria-label="Dismiss announcement"
            className="text-[#E6CFAF] hover:text-white shrink-0 p-0.5 transition-colors"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      <header className="border-b border-[#EADBCB] bg-white/95">
        <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4 lg:gap-8">
          {/* Zone 1: Mobile toggle + Single-Line Brand Wordmark */}
          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden w-11 h-11 -ml-2 inline-flex items-center justify-center rounded-xl text-[#23131A] hover:bg-[#FFF0F5] hover:text-[#D6336C] transition-colors"
            >
              <Menu className="w-5 h-5" />
            </button>

            <Link
              to="/"
              className="font-display text-xl sm:text-2xl font-bold tracking-[0.08em] text-[#23131A] whitespace-nowrap shrink-0 flex items-center gap-2 hover:text-[#D6336C] transition-colors"
            >
              {settings.logoUrl ? (
                <SafeImage
                  src={settings.logoUrl}
                  alt={settings.logoText}
                  loading="eager"
                  className="h-8 w-auto object-contain"
                />
              ) : (
                <span>{settings.logoText || 'XH FASHION'}</span>
              )}
            </Link>
          </div>

          {/* Zone 2: Clean Desktop Navigation Links */}
          <nav
            aria-label="Primary"
            className="hidden lg:flex items-center gap-7 text-[13px] font-semibold text-[#5A424D]"
          >
            <Link
              to="/"
              className="hover:text-[#D6336C] transition-colors whitespace-nowrap shrink-0 py-1"
            >
              Home
            </Link>
            <Link
              to="/shop"
              className="hover:text-[#D6336C] transition-colors whitespace-nowrap shrink-0 py-1"
            >
              Shop All
            </Link>
            <div
              className="relative"
              onMouseEnter={() => setCategoriesMenuOpen(true)}
              onMouseLeave={() => setCategoriesMenuOpen(false)}
            >
              <button
                type="button"
                onClick={() => setCategoriesMenuOpen((v) => !v)}
                className="inline-flex items-center gap-1 hover:text-[#D6336C] transition-colors whitespace-nowrap shrink-0 py-2"
              >
                <span>Collections</span>
                <ChevronDown className="w-3.5 h-3.5 text-[#C6A068]" aria-hidden="true" />
              </button>

              {categoriesMenuOpen && (
                <div className="absolute left-0 top-full w-[420px] bg-white border border-[#EADBCB] rounded-2xl shadow-xl p-4 grid grid-cols-2 gap-2 z-50">
                  {categories.slice(0, 14).map((item) => (
                    <Link
                      key={item.id}
                      to={`/category/${item.slug}`}
                      onClick={() => setCategoriesMenuOpen(false)}
                      className="group flex items-center gap-2.5 p-2 rounded-xl border border-transparent hover:border-[#F5C2D4] hover:bg-[#FFF5F8] transition-all"
                    >
                      <div className="w-8 h-8 rounded-lg overflow-hidden border border-[#EADBCB] shrink-0 bg-[#FFF9FB]">
                        <SafeImage
                          src={item.image}
                          alt={item.name}
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <span className="text-xs font-medium text-[#23131A] group-hover:text-[#D6336C] truncate">
                        {item.name}
                      </span>
                    </Link>
                  ))}
                </div>
              )}
            </div>
            <Link
              to="/category/new-arrivals"
              className="hover:text-[#D6336C] transition-colors whitespace-nowrap shrink-0 py-1"
            >
              New Arrivals
            </Link>
            <Link
              to="/category/special-offers"
              className="text-[#D6336C] hover:text-[#B82356] transition-colors whitespace-nowrap shrink-0 py-1"
            >
              Special Offers
            </Link>
          </nav>

          {/* Zone 3: Search + Animated Pink Bag CTA */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setSearchOpen(!searchOpen)}
              aria-label="Search products"
              className="w-11 h-11 inline-flex items-center justify-center rounded-xl border border-[#EADBCB] bg-[#FFFDFD] text-[#23131A] hover:border-[#D6336C] hover:text-[#D6336C] hover:bg-[#FFF0F5] transition-colors"
            >
              <Search className="w-[18px] h-[18px]" />
            </button>

            <button
              type="button"
              onClick={() => setCartDrawerOpen(true)}
              aria-label={`Open shopping bag, ${cartCount} items`}
              className="btn-pink-lux h-11 px-4 rounded-xl inline-flex items-center gap-2 text-xs font-semibold whitespace-nowrap shrink-0"
            >
              <ShoppingBag className="w-4 h-4" aria-hidden="true" />
              <span className="hidden sm:inline">Bag</span>
              <span className="font-mono tabular-nums bg-white/20 px-1.5 py-0.5 rounded-md">
                {cartCount}
              </span>
            </button>
          </div>
        </div>

        {/* Expandable Search Bar */}
        {searchOpen && (
          <div className="border-t border-[#EADBCB] bg-[#FFF5F8] px-4 sm:px-6 lg:px-8 py-3.5">
            <form
              onSubmit={handleSearchSubmit}
              className="max-w-2xl mx-auto flex items-center gap-2"
            >
              <label htmlFor="global-search-input" className="sr-only">
                Search XH FASHION products
              </label>
              <input
                id="global-search-input"
                type="search"
                autoFocus
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search T-Shirts, Drop Shoulder, Panjabi, Women's..."
                className="flex-1 h-11 px-4 rounded-xl bg-white border border-[#EADBCB] text-base sm:text-sm text-[#23131A] placeholder:text-[#9A7E8B] focus:outline-none focus:border-[#D6336C]"
              />
              <button
                type="submit"
                className="btn-pink-lux h-11 px-5 rounded-xl text-sm font-semibold whitespace-nowrap"
              >
                Search
              </button>
              <button
                type="button"
                onClick={() => setSearchOpen(false)}
                aria-label="Close search"
                className="w-11 h-11 inline-flex items-center justify-center rounded-xl text-[#6D5460] hover:text-[#D6336C]"
              >
                <X className="w-4 h-4" />
              </button>
            </form>
          </div>
        )}
      </header>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden flex"
          role="dialog"
          aria-modal="true"
          aria-label="Mobile menu"
        >
          <div
            className="fixed inset-0 bg-[#23131A]/50 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative z-10 w-80 max-w-[88vw] bg-[#FFFDFD] h-full flex flex-col border-r border-[#EADBCB] shadow-2xl">
            <div className="px-5 py-4 border-b border-[#EADBCB] bg-[#FFF5F8] flex items-center justify-between">
              <span className="font-display text-lg font-bold tracking-[0.1em] text-[#23131A]">
                {settings.logoText || 'XH FASHION'}
              </span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close navigation menu"
                className="w-11 h-11 inline-flex items-center justify-center rounded-xl text-[#6D5460] hover:text-[#D6336C]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-5 py-5 space-y-6">
              <form onSubmit={handleSearchSubmit} className="flex gap-2">
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search fashion..."
                  className="flex-1 h-11 px-3.5 rounded-xl border border-[#EADBCB] bg-white text-base text-[#23131A] focus:outline-none focus:border-[#D6336C]"
                />
                <button
                  type="submit"
                  aria-label="Submit search"
                  className="btn-pink-lux w-11 h-11 rounded-xl inline-flex items-center justify-center shrink-0"
                >
                  <Search className="w-4 h-4" />
                </button>
              </form>

              <div className="space-y-2">
                <p className="text-[11px] uppercase tracking-[0.18em] text-[#B89060] font-semibold mb-2">
                  Explore Store
                </p>
                {[
                  { label: 'Home', to: '/' },
                  { label: 'All Collections', to: '/shop' },
                  { label: 'New Arrivals', to: '/category/new-arrivals' },
                  { label: "Women's Fashion", to: '/category/womens-fashion' },
                  { label: 'Special Offers', to: '/category/special-offers' },
                ].map((link) => (
                  <Link
                    key={link.to}
                    to={link.to}
                    onClick={() => setMobileMenuOpen(false)}
                    className="flex items-center justify-between py-3 px-3.5 rounded-xl bg-white border border-[#F2E4D9] text-sm font-semibold text-[#23131A] hover:border-[#D6336C] hover:text-[#D6336C] transition-colors"
                  >
                    <span>{link.label}</span>
                    <ArrowRight className="w-3.5 h-3.5 text-[#C6A068]" />
                  </Link>
                ))}
              </div>

              <div className="space-y-2">
                <p className="text-[11px] uppercase tracking-[0.18em] text-[#B89060] font-semibold mb-2">
                  Shop Categories
                </p>
                <div className="grid grid-cols-2 gap-2">
                  {categories.map((cat) => (
                    <Link
                      key={cat.id}
                      to={`/category/${cat.slug}`}
                      onClick={() => setMobileMenuOpen(false)}
                      className="flex items-center gap-2 p-2.5 rounded-xl border border-[#EADBCB] bg-white hover:border-[#D6336C] hover:bg-[#FFF5F8] transition-all min-h-[44px]"
                    >
                      <div className="w-7 h-7 rounded-lg overflow-hidden shrink-0 border border-[#EADBCB]">
                        <SafeImage src={cat.image} alt={cat.name} className="w-full h-full object-cover" />
                      </div>
                      <span className="text-xs font-medium text-[#23131A] line-clamp-1">
                        {cat.name}
                      </span>
                    </Link>
                  ))}
                </div>
              </div>
            </div>

            <div className="p-4 border-t border-[#EADBCB] bg-[#FFF5F8] text-xs text-[#6D5460] flex items-center justify-between">
              <Link
                to="/policy/delivery"
                onClick={() => setMobileMenuOpen(false)}
                className="font-medium hover:text-[#D6336C] py-1"
              >
                Delivery &amp; Returns
              </Link>
              <Link
                to="/admin"
                onClick={() => setMobileMenuOpen(false)}
                className="font-medium hover:text-[#D6336C] py-1"
              >
                Admin Portal
              </Link>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ArrowUpRight, RefreshCw, ShieldCheck, Truck } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { ProductCard } from '../components/ProductCard';
import { SafeImage } from '../components/SafeImage';

type CollectionTab =
  | 'new_arrivals'
  | 'best_sellers'
  | 'trending'
  | 'featured'
  | 'special_offers'
  | 'seasonal';

export function HomePage() {
  const { products, categories, banners, settings, loadingStore } = useStore();
  const [activeTab, setActiveTab] = useState<CollectionTab>('new_arrivals');

  const heroBanners = banners.filter((b) => b.placement === 'hero');
  const latestCustomHero = heroBanners.find((b) => b.sortOrder === 0) || heroBanners[0];
  const promoBanners = banners.filter((b) => b.placement === 'promo_1' || b.placement === 'promo_2');

  const heroTitle = latestCustomHero?.title || settings.heroHeadline || 'STYLE THAT DEFINES YOU';
  const heroSubtitle = latestCustomHero?.subtitle || settings.heroSubtitle || 'Discover Your Everyday Fashion.';
  const heroCta = latestCustomHero?.ctaLabel || settings.heroCtaText || 'Shop Now';
  const heroLink = latestCustomHero?.ctaLink || '/shop';
  const heroImage =
    (latestCustomHero?.sortOrder === 0 ? latestCustomHero.image : settings.heroImage) ||
    latestCustomHero?.image ||
    '/src/assets/images/hero_xh_editorial_1796917474007.jpg';

  const filteredCollection = useMemo(() => {
    const list = products.filter((p) => {
      if (activeTab === 'new_arrivals') return p.isNewArrival;
      if (activeTab === 'best_sellers') return p.isBestSeller;
      if (activeTab === 'trending') return p.isTrending;
      if (activeTab === 'featured') return p.isFeatured;
      if (activeTab === 'special_offers') return p.isSpecialOffer || (p.discountPrice > 0 && p.discountPrice < p.price);
      if (activeTab === 'seasonal') return p.isSeasonal;
      return true;
    });
    return (list.length > 0 ? list : products).slice(0, 8);
  }, [products, activeTab]);

  const collectionTabs: { id: CollectionTab; label: string }[] = [
    { id: 'new_arrivals', label: 'New Arrivals' },
    { id: 'best_sellers', label: 'Best Sellers' },
    { id: 'trending', label: 'Trending' },
    { id: 'featured', label: 'Featured' },
    { id: 'special_offers', label: 'Special Offers' },
    { id: 'seasonal', label: 'Seasonal' },
  ];

  const testimonials = [
    {
      name: 'Tanvir Ahmed',
      role: 'Architect, Banani, Dhaka',
      quote:
        'Ordered two 240 GSM drop shoulder tees and a charcoal Panjabi. The collar rib holds its structure after washes and delivery arrived in 24 hours.',
    },
    {
      name: 'Nusrat Jahan',
      role: 'Creative Director, Dhanmondi, Dhaka',
      quote:
        'The linen blazer set fits cleanly out of the box with crisp seams. WhatsApp order confirmation made tracking effortless.',
    },
    {
      name: 'Rafiqul Islam',
      role: 'Software Engineer, Sylhet',
      quote:
        'Outside Dhaka delivery took two days for ৳120 with Cash on Delivery. Both the Oxford shirt and straight denim match the size chart accurately.',
    },
  ];

  return (
    <main className="bg-[#FFF9FB] text-[#23131A]">
      {/* Hero Banner */}
      <section className="relative w-full bg-[#24101A] overflow-hidden">
        <div className="relative h-[500px] sm:h-[600px] lg:h-[680px] w-full">
          <SafeImage
            src={heroImage}
            alt="XH FASHION Campaign Editorial"
            loading="eager"
            className="w-full h-full object-cover object-center"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#24101A]/90 via-[#24101A]/40 to-[#24101A]/15" />

          <div className="absolute inset-0 max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 flex flex-col justify-end pb-12 sm:pb-16 lg:pb-20">
            <div className="max-w-2xl space-y-4">
              <p className="text-xs uppercase tracking-[0.22em] text-[#F5DFC2] font-semibold">
                {settings.storeName} · Dhaka Atelier
              </p>
              <h1
                className="font-display font-bold text-white tracking-tight leading-[1.06]"
                style={{ fontSize: 'clamp(2.25rem, 4.5vw, 4rem)', textWrap: 'balance' }}
              >
                {heroTitle}
              </h1>
              <p className="text-base sm:text-lg text-[#F9EBF0] max-w-xl leading-relaxed">
                {heroSubtitle}
              </p>
              <div className="pt-2 flex flex-wrap items-center gap-3">
                <Link
                  to={heroLink}
                  className="btn-pink-lux inline-flex items-center gap-2.5 px-7 h-12 rounded-xl text-sm font-semibold tracking-wide whitespace-nowrap"
                >
                  <span>{heroCta}</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </Link>
                <Link
                  to="/category/new-arrivals"
                  className="btn-gold-lux inline-flex items-center px-6 h-12 rounded-xl text-sm font-semibold whitespace-nowrap"
                >
                  New Arrivals
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Upgraded Visual Boutique Category Buttons */}
      <section className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-14 border-b border-[#EADBCB]">
        <div className="flex items-end justify-between gap-4 mb-7">
          <div>
            <p className="text-xs uppercase tracking-[0.18em] text-[#B08855] font-semibold mb-1">
              Curated Departments
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-[#23131A]">
              Shop by Category
            </h2>
          </div>
          <Link
            to="/shop"
            className="btn-gold-lux px-4 h-10 rounded-xl inline-flex items-center gap-1.5 text-xs font-semibold whitespace-nowrap shrink-0"
          >
            <span>All ({categories.length})</span>
            <ArrowRight className="w-3.5 h-3.5 text-[#D6336C]" aria-hidden="true" />
          </Link>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-7 gap-3 sm:gap-3.5">
          {categories.slice(0, 14).map((cat) => (
            <Link
              key={cat.id}
              to={`/category/${cat.slug}`}
              className="group relative overflow-hidden rounded-2xl bg-white border border-[#EADBCB] p-3 hover:border-[#D6336C] hover:bg-gradient-to-b hover:from-white hover:to-[#FFF2F6] transition-all duration-200 hover:-translate-y-1 hover:shadow-[0_12px_24px_-12px_rgba(214,51,108,0.3)] flex flex-col gap-2.5 min-h-[126px]"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="w-11 h-11 rounded-xl overflow-hidden border border-[#E6CFAF] bg-[#FFF4F7] shrink-0">
                  <SafeImage
                    src={cat.image}
                    alt={cat.name}
                    className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-110"
                  />
                </div>
                <span className="w-7 h-7 rounded-full bg-[#FFF5F8] border border-[#EADBCB] inline-flex items-center justify-center text-[#B08855] group-hover:bg-[#D6336C] group-hover:text-white group-hover:border-[#D6336C] transition-colors shrink-0">
                  <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                </span>
              </div>

              <div className="mt-auto">
                <span className="block text-[13px] font-semibold text-[#23131A] group-hover:text-[#D6336C] transition-colors line-clamp-1">
                  {cat.name}
                </span>
                <span className="block text-[11px] text-[#7E6370] line-clamp-1 mt-0.5">
                  {cat.description || 'Explore collection'}
                </span>
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* Product Collections Showcase */}
      <section className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-16">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 mb-10">
          <div>
            <p className="text-xs uppercase tracking-[0.18em] text-[#B08855] font-semibold mb-1.5">
              Signature Wardrobe
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-[#23131A]">
              {settings.featuredCollectionTitle || 'Curated Essentials'}
            </h2>
          </div>

          <div
            className="flex items-center gap-2 overflow-x-auto scrollbar-none pb-1"
            role="tablist"
            aria-label="Product collections"
          >
            {collectionTabs.map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setActiveTab(tab.id)}
                  className={`h-10 px-4 rounded-xl text-xs font-semibold transition-all whitespace-nowrap shrink-0 ${
                    active
                      ? 'btn-pink-lux'
                      : 'bg-white text-[#5A424D] border border-[#EADBCB] hover:border-[#D6336C] hover:text-[#D6336C]'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        {loadingStore ? (
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-5 sm:gap-6">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="animate-pulse space-y-3">
                <div className="aspect-[4/5] rounded-2xl bg-[#F8E7EE]" />
                <div className="h-3 w-20 rounded bg-[#F8E7EE]" />
                <div className="h-4 w-3/4 rounded bg-[#F8E7EE]" />
                <div className="h-4 w-16 rounded bg-[#F8E7EE]" />
              </div>
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-x-4 gap-y-9 sm:gap-x-6 sm:gap-y-10">
            {filteredCollection.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        )}

        <div className="mt-12 text-center">
          <Link
            to="/shop"
            className="btn-pink-lux inline-flex items-center gap-2.5 px-8 h-12 rounded-xl text-sm font-semibold"
          >
            <span>Browse Full Catalog</span>
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </Link>
        </div>
      </section>

      {/* Promotional Ad Banners (Admin-Configurable) */}
      {promoBanners.length > 0 && (
        <section className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 pb-16">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-stretch">
            {promoBanners.map((banner) => (
              <Link
                key={banner.id}
                to={banner.ctaLink || '/shop'}
                className="group relative overflow-hidden rounded-2xl border border-[#EADBCB] bg-[#24101A] min-h-[320px] sm:min-h-[380px] flex items-end"
              >
                <SafeImage
                  src={banner.image}
                  alt={banner.title}
                  className="absolute inset-0 w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.04]"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#24101A]/90 via-[#24101A]/35 to-transparent" />
                <div className="relative z-10 p-7 sm:p-9 max-w-md text-white space-y-2.5">
                  <h3 className="font-display text-2xl font-semibold tracking-tight">
                    {banner.title}
                  </h3>
                  {banner.subtitle && (
                    <p className="text-sm text-[#F7E7EE] leading-relaxed">{banner.subtitle}</p>
                  )}
                  <span className="btn-pink-lux inline-flex items-center gap-2 px-4 h-9 rounded-lg text-xs font-semibold mt-1">
                    {banner.ctaLabel || 'Explore'}
                    <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </span>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* Why Choose XH Fashion + Delivery & Return Assurance */}
      <section className="bg-white border-y border-[#EADBCB] py-14 sm:py-16">
        <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl mb-10">
            <p className="text-xs uppercase tracking-[0.18em] text-[#B08855] font-semibold mb-1.5">
              Why Choose XH Fashion
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-[#23131A]">
              Crafted with Fabric Integrity, Fair Pricing &amp; Reliable Delivery
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 sm:gap-8">
            <div className="rounded-2xl border border-[#EADBCB] p-7 bg-[#FFF9FB] space-y-3">
              <div className="w-11 h-11 rounded-xl bg-white border border-[#EADBCB] flex items-center justify-center">
                <ShieldCheck className="w-5 h-5 text-[#D6336C]" aria-hidden="true" />
              </div>
              <h3 className="font-display text-lg font-semibold text-[#23131A]">
                Combed Cotton &amp; Verified GSM
              </h3>
              <p className="text-sm text-[#6D5460] leading-relaxed">
                Every garment specifies exact fabric composition and GSM weight — from 240 GSM drop shoulder tees to breathable cotton-linen Panjabis.
              </p>
            </div>

            <div className="rounded-2xl border border-[#EADBCB] p-7 bg-[#FFF9FB] space-y-3">
              <div className="w-11 h-11 rounded-xl bg-white border border-[#EADBCB] flex items-center justify-center">
                <Truck className="w-5 h-5 text-[#D6336C]" aria-hidden="true" />
              </div>
              <h3 className="font-display text-lg font-semibold text-[#23131A]">
                Transparent Nationwide Delivery
              </h3>
              <p className="text-sm text-[#6D5460] leading-relaxed">
                Inside Dhaka ৳{settings.insideDhakaCharge} (24–48 hrs) and Outside Dhaka ৳
                {settings.outsideDhakaCharge} across all 64 districts with Cash on Delivery, bKash, and Nagad.
              </p>
            </div>

            <div className="rounded-2xl border border-[#EADBCB] p-7 bg-[#FFF9FB] space-y-3">
              <div className="w-11 h-11 rounded-xl bg-white border border-[#EADBCB] flex items-center justify-center">
                <RefreshCw className="w-5 h-5 text-[#D6336C]" aria-hidden="true" />
              </div>
              <h3 className="font-display text-lg font-semibold text-[#23131A]">
                7-Day Size Exchange Guarantee
              </h3>
              <p className="text-sm text-[#6D5460] leading-relaxed">
                Need a different fit? Exchange any unworn item with tags intact within 7 days via WhatsApp support ({settings.contactPhone}).
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Customer Testimonials */}
      <section className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-16">
        <div className="mb-10">
          <p className="text-xs uppercase tracking-[0.18em] text-[#B08855] font-semibold mb-1.5">
            Client Feedback
          </p>
          <h2 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-[#23131A]">
            Worn Across Bangladesh
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {testimonials.map((t) => (
            <blockquote
              key={t.name}
              className="rounded-2xl bg-white border border-[#EADBCB] p-7 flex flex-col justify-between gap-6"
            >
              <p className="text-sm text-[#5A424D] leading-relaxed">&ldquo;{t.quote}&rdquo;</p>
              <footer className="pt-4 border-t border-[#F4E6EC]">
                <p className="text-sm font-semibold text-[#23131A]">{t.name}</p>
                <p className="text-xs text-[#B08855]">{t.role}</p>
              </footer>
            </blockquote>
          ))}
        </div>
      </section>
    </main>
  );
}

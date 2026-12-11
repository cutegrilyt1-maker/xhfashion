import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Check, Minus, Plus, Ruler, ShoppingBag, X, ZoomIn } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import {
  formatBDT,
  getDiscountPercent,
  getEffectivePrice,
  SIZE_CHARTS,
} from '../lib/validation';
import { SafeImage } from '../components/SafeImage';
import { ProductCard } from '../components/ProductCard';

export function ProductDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { products, addToCart, setCartDrawerOpen, settings } = useStore();

  const product = useMemo(
    () => products.find((p) => p.id === id || p.slug === id),
    [products, id]
  );

  const [activeImageIdx, setActiveImageIdx] = useState(0);
  const [selectedSize, setSelectedSize] = useState('');
  const [selectedColor, setSelectedColor] = useState('');
  const [qty, setQty] = useState(1);
  const [zoomOpen, setZoomOpen] = useState(false);
  const [sizeGuideOpen, setSizeGuideOpen] = useState(false);
  const [sizeUnit, setSizeUnit] = useState<'in' | 'cm'>('in');
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    if (product) {
      setActiveImageIdx(0);
      const firstAvail =
        product.sizes.find((sz) => (product.sizeStock?.[sz] ?? product.stock) > 0) ||
        product.sizes[0] ||
        '';
      setSelectedSize(firstAvail);
      setSelectedColor(product.colors[0] || '');
      setQty(1);
      setFeedback(null);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, [product]);

  if (!product) {
    return (
      <main className="min-h-[60vh] flex flex-col items-center justify-center p-8 text-center bg-[#FFF9FB]">
        <h1 className="font-display text-2xl font-semibold mb-2">Product Not Found</h1>
        <p className="text-sm text-[#6D5460] mb-6">
          This piece may have been archived or moved to another collection.
        </p>
        <Link
          to="/shop"
          className="btn-pink-lux px-6 h-11 rounded-xl inline-flex items-center text-sm font-semibold"
        >
          Browse Catalog
        </Link>
      </main>
    );
  }

  const effectivePrice = getEffectivePrice(product.price, product.discountPrice);
  const discountPct = getDiscountPercent(product.price, product.discountPrice);
  const sizeStockCount =
    selectedSize && product.sizeStock && typeof product.sizeStock[selectedSize] === 'number'
      ? product.sizeStock[selectedSize]
      : product.stock;
  const isOutOfStock = product.status === 'out_of_stock' || product.stock <= 0 || sizeStockCount <= 0;

  const relatedProducts = products
    .filter((p) => p.id !== product.id && p.category === product.category)
    .slice(0, 4);

  const handleAdd = (goCheckout: boolean) => {
    if (!selectedSize) {
      setFeedback('Please select a size.');
      return;
    }
    const res = addToCart(product, selectedSize, selectedColor || 'Standard', qty);
    if (!res.ok) {
      setFeedback(res.error || 'Unable to add to bag.');
      return;
    }
    setFeedback(null);
    if (goCheckout) {
      navigate('/checkout');
    } else {
      setCartDrawerOpen(true);
    }
  };

  const chartRows = SIZE_CHARTS[product.sizeChartType || 'tops'] || SIZE_CHARTS.tops;

  return (
    <main className="bg-[#FFF9FB] pt-6 pb-24 lg:py-12">
      <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8">
        {/* Breadcrumb */}
        <nav aria-label="Breadcrumb" className="text-xs text-[#7E6370] mb-6 flex items-center gap-2">
          <Link to="/" className="hover:text-[#D6336C]">
            Home
          </Link>
          <span aria-hidden="true">/</span>
          <Link to="/shop" className="hover:text-[#D6336C]">
            Shop
          </Link>
          <span aria-hidden="true">/</span>
          <span className="text-[#23131A] font-medium truncate">{product.name}</span>
        </nav>

        <div className="grid grid-cols-1 lg:grid-cols-[1.15fr_0.85fr] gap-8 lg:gap-14 items-start">
          {/* Left: Gallery with Zoom */}
          <div className="space-y-3 lg:sticky lg:top-24">
            <div className="relative aspect-[4/5] rounded-2xl bg-[#FFF4F7] border border-[#EADBCB] overflow-hidden group">
              <SafeImage
                src={product.images[activeImageIdx] || product.images[0]}
                alt={`${product.name} view ${activeImageIdx + 1}`}
                loading="eager"
                className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.04] cursor-zoom-in"
              />
              <button
                type="button"
                onClick={() => setZoomOpen(true)}
                aria-label="Zoom product image"
                className="btn-gold-lux absolute bottom-4 right-4 h-10 px-3.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <ZoomIn className="w-4 h-4 text-[#D6336C]" aria-hidden="true" />
                <span>Zoom</span>
              </button>
            </div>

            {product.images.length > 1 && (
              <div className="grid grid-cols-5 gap-3">
                {product.images.map((img, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setActiveImageIdx(idx)}
                    aria-label={`View image ${idx + 1}`}
                    className={`aspect-[4/5] rounded-xl border overflow-hidden bg-[#FFF4F7] transition-all ${
                      idx === activeImageIdx
                        ? 'border-[#D6336C] ring-2 ring-[#D6336C]/40'
                        : 'border-[#EADBCB] opacity-75 hover:opacity-100'
                    }`}
                  >
                    <SafeImage src={img} alt={`${product.name} thumbnail ${idx + 1}`} className="w-full h-full object-cover" />
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Right: Contiguous Purchase Module */}
          <div className="rounded-2xl bg-white border border-[#EADBCB] p-6 sm:p-8 space-y-6 lg:sticky lg:top-24">
            <div>
              <div className="flex items-center gap-2 text-xs text-[#B08855] uppercase tracking-[0.14em] font-semibold mb-2">
                <span>{product.category}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono text-[#7E6370]">SKU: {product.sku}</span>
              </div>

              <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-[#23131A]">
                {product.name}
              </h1>

              <div className="mt-4 flex items-baseline gap-3 font-mono tabular-nums">
                <span className="text-2xl font-bold text-[#D6336C]">
                  {formatBDT(effectivePrice)}
                </span>
                {discountPct > 0 && (
                  <>
                    <span className="text-base text-[#A38A96] line-through">
                      {formatBDT(product.price)}
                    </span>
                    <span className="text-xs font-semibold bg-[#FFF0F5] text-[#D6336C] border border-[#F5C2D4] px-2.5 py-0.5 rounded-lg">
                      SAVE {discountPct}%
                    </span>
                  </>
                )}
              </div>
            </div>

            <p className="text-sm text-[#5A424D] leading-relaxed border-t border-[#F4E6EC] pt-5">
              {product.description}
            </p>

            {/* Fabric & GSM specs */}
            <div className="grid grid-cols-2 gap-3 text-xs border-y border-[#F4E6EC] py-4">
              <div>
                <span className="text-[#8E7480] block">Fabric</span>
                <span className="font-semibold text-[#23131A]">{product.fabric || 'Combed Cotton'}</span>
              </div>
              <div>
                <span className="text-[#8E7480] block">Weight / Spec</span>
                <span className="font-semibold text-[#23131A]">{product.gsm || 'Standard Weight'}</span>
              </div>
            </div>

            {/* Color Selector */}
            {product.colors.length > 0 && (
              <div>
                <p className="text-xs font-medium text-[#6D5460] mb-2.5">
                  Color: <span className="text-[#23131A] font-semibold">{selectedColor}</span>
                </p>
                <div className="flex flex-wrap gap-2">
                  {product.colors.map((color) => {
                    const active = selectedColor === color;
                    return (
                      <button
                        key={color}
                        type="button"
                        onClick={() => setSelectedColor(color)}
                        className={`min-h-[42px] px-4 rounded-xl text-xs font-semibold border transition-all ${
                          active
                            ? 'btn-pink-lux'
                            : 'bg-white text-[#23131A] border-[#EADBCB] hover:border-[#D6336C]'
                        }`}
                      >
                        {color}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Size Selector + Size Guide */}
            <div>
              <div className="flex items-center justify-between mb-2.5">
                <p className="text-xs font-medium text-[#6D5460]">
                  Size: <span className="text-[#23131A] font-semibold">{selectedSize}</span>
                </p>
                <button
                  type="button"
                  onClick={() => setSizeGuideOpen(true)}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#D6336C] underline underline-offset-4 hover:text-[#B82356]"
                >
                  <Ruler className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Size Chart</span>
                </button>
              </div>

              <div className="flex flex-wrap gap-2">
                {product.sizes.map((sz) => {
                  const szStock =
                    product.sizeStock && typeof product.sizeStock[sz] === 'number'
                      ? product.sizeStock[sz]
                      : product.stock;
                  const disabled = product.status === 'out_of_stock' || szStock <= 0;
                  const active = selectedSize === sz;
                  return (
                    <button
                      key={sz}
                      type="button"
                      disabled={disabled}
                      onClick={() => {
                        setSelectedSize(sz);
                        setQty(1);
                        setFeedback(null);
                      }}
                      className={`min-w-[54px] h-11 px-3.5 rounded-xl text-xs font-semibold border transition-all ${
                        disabled
                          ? 'bg-neutral-100 text-neutral-400 border-neutral-200 line-through cursor-not-allowed'
                          : active
                            ? 'btn-pink-lux'
                            : 'bg-white text-[#23131A] border-[#EADBCB] hover:border-[#D6336C]'
                      }`}
                    >
                      {sz}
                    </button>
                  );
                })}
              </div>

              <p className="mt-2.5 text-xs text-[#6D5460] flex items-center gap-1.5">
                {isOutOfStock ? (
                  <span className="text-rose-600 font-semibold">Out of stock in this size</span>
                ) : (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-700" aria-hidden="true" />
                    <span>
                      In stock ({sizeStockCount} available in {selectedSize})
                    </span>
                  </>
                )}
              </p>
            </div>

            {/* Quantity & Action CTAs */}
            <div className="space-y-3 pt-2">
              <div className="flex items-center gap-4">
                <span className="text-xs font-medium text-[#6D5460]">Quantity</span>
                <div className="inline-flex items-center rounded-xl border border-[#EADBCB] bg-[#FFF9FB]">
                  <button
                    type="button"
                    aria-label="Decrease quantity"
                    disabled={isOutOfStock || qty <= 1}
                    onClick={() => setQty((q) => Math.max(1, q - 1))}
                    className="w-11 h-11 inline-flex items-center justify-center hover:bg-[#FFF0F5] disabled:opacity-40"
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <span className="w-10 text-center text-sm font-mono tabular-nums font-semibold">
                    {qty}
                  </span>
                  <button
                    type="button"
                    aria-label="Increase quantity"
                    disabled={isOutOfStock || qty >= sizeStockCount}
                    onClick={() => setQty((q) => Math.min(sizeStockCount, q + 1))}
                    className="w-11 h-11 inline-flex items-center justify-center hover:bg-[#FFF0F5] disabled:opacity-40"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {feedback && <p className="text-xs text-rose-600 font-semibold">{feedback}</p>}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                <button
                  type="button"
                  disabled={isOutOfStock}
                  onClick={() => handleAdd(false)}
                  className="btn-gold-lux h-12 px-6 rounded-xl text-sm font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  <ShoppingBag className="w-4 h-4 text-[#D6336C]" aria-hidden="true" />
                  <span>Add to Cart</span>
                </button>

                <button
                  type="button"
                  disabled={isOutOfStock}
                  onClick={() => handleAdd(true)}
                  className="btn-pink-lux h-12 px-6 rounded-xl text-sm font-semibold disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  Buy Now
                </button>
              </div>
            </div>

            <div className="pt-4 border-t border-[#F4E6EC] text-xs text-[#6D5460] space-y-1">
              <p>Inside Dhaka Delivery: {formatBDT(settings.insideDhakaCharge)} (24–48 hours)</p>
              <p>Outside Dhaka Delivery: {formatBDT(settings.outsideDhakaCharge)} (2–4 business days)</p>
              <p>Payment: Cash on Delivery, bKash, Nagad</p>
            </div>
          </div>
        </div>

        {/* Related Products */}
        {relatedProducts.length > 0 && (
          <section className="mt-16 pt-12 border-t border-[#EADBCB]">
            <h2 className="font-display text-2xl font-semibold tracking-tight mb-8 text-[#23131A]">
              Related Pieces
            </h2>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 sm:gap-6">
              {relatedProducts.map((p) => (
                <ProductCard key={p.id} product={p} />
              ))}
            </div>
          </section>
        )}
      </div>

      {/* Mobile Thumb-Friendly Sticky Bar */}
      <div className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur-md border-t border-[#EADBCB] px-4 py-2.5 flex items-center justify-between gap-3 shadow-lg">
        <div className="min-w-0">
          <p className="text-[11px] text-[#7E6370] truncate">{product.name}</p>
          <p className="font-mono tabular-nums text-base font-bold text-[#D6336C]">
            {formatBDT(effectivePrice)}
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={isOutOfStock}
            onClick={() => handleAdd(false)}
            className="btn-gold-lux h-11 px-4 rounded-xl text-xs font-semibold"
          >
            Add
          </button>
          <button
            type="button"
            disabled={isOutOfStock}
            onClick={() => handleAdd(true)}
            className="btn-pink-lux h-11 px-5 rounded-xl text-xs font-semibold"
          >
            Buy Now
          </button>
        </div>
      </div>

      {/* Image Zoom Modal */}
      {zoomOpen && (
        <div
          className="fixed inset-0 z-50 bg-[#23131A]/90 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Product image zoom"
          onClick={() => setZoomOpen(false)}
        >
          <button
            type="button"
            onClick={() => setZoomOpen(false)}
            aria-label="Close zoom"
            className="absolute top-4 right-4 w-11 h-11 rounded-xl bg-white/15 text-white inline-flex items-center justify-center hover:bg-white/25"
          >
            <X className="w-5 h-5" />
          </button>
          <img
            src={product.images[activeImageIdx] || product.images[0]}
            alt={product.name}
            referrerPolicy="no-referrer"
            className="max-h-[90vh] max-w-[92vw] object-contain rounded-xl"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}

      {/* Size Chart Modal */}
      {sizeGuideOpen && (
        <div
          className="fixed inset-0 z-50 bg-[#23131A]/50 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Size Chart"
        >
          <div className="bg-white border border-[#EADBCB] rounded-2xl max-w-lg w-full p-6 sm:p-8 space-y-5 shadow-2xl">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-display text-xl font-semibold">Size Guide</h2>
                <p className="text-xs text-[#B08855] mt-0.5">{product.category}</p>
              </div>
              <button
                type="button"
                onClick={() => setSizeGuideOpen(false)}
                aria-label="Close size chart"
                className="w-10 h-10 rounded-xl inline-flex items-center justify-center text-[#6D5460] hover:text-[#D6336C]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="inline-flex rounded-xl border border-[#EADBCB] p-1 bg-[#FFF5F8]">
              <button
                type="button"
                onClick={() => setSizeUnit('in')}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold ${
                  sizeUnit === 'in' ? 'bg-white text-[#D6336C] shadow-xs' : 'text-[#6D5460]'
                }`}
              >
                Inches
              </button>
              <button
                type="button"
                onClick={() => setSizeUnit('cm')}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold ${
                  sizeUnit === 'cm' ? 'bg-white text-[#D6336C] shadow-xs' : 'text-[#6D5460]'
                }`}
              >
                Centimeters
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse font-mono tabular-nums">
                <thead>
                  <tr className="border-b border-[#EADBCB] text-[#7E6370]">
                    <th className="py-2.5 pr-4 font-semibold">Size</th>
                    {product.sizeChartType === 'bottoms' ? (
                      <>
                        <th className="py-2.5 pr-4 font-semibold">Waist</th>
                        <th className="py-2.5 pr-4 font-semibold">Length</th>
                      </>
                    ) : (
                      <>
                        <th className="py-2.5 pr-4 font-semibold">Chest</th>
                        <th className="py-2.5 pr-4 font-semibold">Length</th>
                        <th className="py-2.5 font-semibold">Shoulder</th>
                      </>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F4E6EC]">
                  {chartRows.map((row) => (
                    <tr key={row.size}>
                      <td className="py-2.5 pr-4 font-semibold text-[#23131A]">{row.size}</td>
                      {product.sizeChartType === 'bottoms' ? (
                        <>
                          <td className="py-2.5 pr-4">{sizeUnit === 'in' ? row.waistIn : row.waistCm}</td>
                          <td className="py-2.5 pr-4">{sizeUnit === 'in' ? row.lengthIn : row.lengthCm}</td>
                        </>
                      ) : (
                        <>
                          <td className="py-2.5 pr-4">{sizeUnit === 'in' ? row.chestIn : row.chestCm}</td>
                          <td className="py-2.5 pr-4">{sizeUnit === 'in' ? row.lengthIn : row.lengthCm}</td>
                          <td className="py-2.5">{sizeUnit === 'in' ? row.shoulderIn : row.shoulderCm}</td>
                        </>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}

import { Link } from 'react-router-dom';
import { ShoppingBag } from 'lucide-react';
import type { Product } from '../types';
import { formatBDT, getDiscountPercent, getEffectivePrice } from '../lib/validation';
import { SafeImage } from './SafeImage';
import { useStore } from '../context/StoreContext';

export function ProductCard({ product }: { product: Product }) {
  const { addToCart, setCartDrawerOpen } = useStore();
  const effectivePrice = getEffectivePrice(product.price, product.discountPrice);
  const discountPct = getDiscountPercent(product.price, product.discountPrice);
  const isOutOfStock = product.status === 'out_of_stock' || product.stock <= 0;

  const firstAvailableSize =
    product.sizes.find((sz) => (product.sizeStock?.[sz] ?? product.stock) > 0) ||
    product.sizes[0] ||
    'M';
  const firstColor = product.colors[0] || 'Standard';

  const handleQuickAdd = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (isOutOfStock) return;
    const res = addToCart(product, firstAvailableSize, firstColor, 1);
    if (res.ok) {
      setCartDrawerOpen(true);
    }
  };

  return (
    <article className="group flex flex-col">
      <Link
        to={`/product/${product.id}`}
        className="relative block aspect-[4/5] w-full overflow-hidden rounded-2xl bg-[#FFF4F7] border border-[#EADBCB] transition-all duration-200 ease-out group-hover:-translate-y-1 group-hover:border-[#D6336C]/50 group-hover:shadow-[0_14px_30px_-14px_rgba(214,51,108,0.28)]"
      >
        <SafeImage
          src={product.images[0]}
          alt={product.name}
          fallbackTitle={product.name}
          className="w-full h-full object-cover object-center transition-transform duration-300 ease-out group-hover:scale-[1.04]"
        />

        {(product.saleBadge || isOutOfStock) && (
          <div className="absolute top-3 left-3 text-[10px] font-semibold tracking-[0.14em] uppercase bg-white/95 text-[#D6336C] px-2.5 py-1 rounded-lg border border-[#EADBCB] shadow-xs">
            {isOutOfStock ? 'Sold Out' : product.saleBadge}
          </div>
        )}

        {!isOutOfStock && (
          <button
            type="button"
            onClick={handleQuickAdd}
            aria-label={`Quick add ${product.name} to bag`}
            className="btn-pink-lux absolute bottom-3 right-3 h-10 px-3.5 rounded-xl text-xs font-semibold tracking-wide inline-flex items-center gap-1.5 opacity-95 md:opacity-0 md:group-hover:opacity-100 md:focus-visible:opacity-100 transition-opacity duration-200 whitespace-nowrap shrink-0"
          >
            <ShoppingBag className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Quick Add</span>
          </button>
        )}
      </Link>

      <div className="pt-3.5 flex flex-col gap-1 px-0.5">
        <div className="flex items-center gap-2 text-xs text-[#7E6370]">
          <span className="uppercase tracking-[0.12em] truncate font-medium text-[#B08855]">
            {product.category}
          </span>
          {product.gsm && (
            <>
              <span aria-hidden="true">·</span>
              <span className="shrink-0">{product.gsm}</span>
            </>
          )}
        </div>

        <Link
          to={`/product/${product.id}`}
          className="text-[15px] font-semibold text-[#23131A] leading-snug line-clamp-1 hover:text-[#D6336C] transition-colors"
        >
          {product.name}
        </Link>

        <div className="flex items-baseline gap-2.5 mt-0.5 font-mono tabular-nums">
          <span className="text-[15px] font-bold text-[#D6336C]">
            {formatBDT(effectivePrice)}
          </span>
          {discountPct > 0 && (
            <>
              <span className="text-xs text-[#A38A96] line-through">
                {formatBDT(product.price)}
              </span>
              <span className="text-xs font-semibold text-[#B08855]">-{discountPct}%</span>
            </>
          )}
        </div>
      </div>
    </article>
  );
}

import { Link, useNavigate } from 'react-router-dom';
import { Minus, Plus, ShoppingBag, Trash2, X } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { formatBDT } from '../lib/validation';
import { SafeImage } from './SafeImage';

export function CartDrawer() {
  const navigate = useNavigate();
  const {
    cart,
    cartCount,
    cartSubtotal,
    cartDrawerOpen,
    setCartDrawerOpen,
    removeFromCart,
    updateCartQty,
    updateCartVariant,
    products,
    settings,
  } = useStore();

  if (!cartDrawerOpen) return null;

  const estimatedDelivery = settings.insideDhakaCharge;
  const estimatedTotal = cartSubtotal + (cart.length > 0 ? estimatedDelivery : 0);

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label="Shopping Bag"
    >
      <div
        className="fixed inset-0 bg-[#23131A]/45 backdrop-blur-xs transition-opacity"
        onClick={() => setCartDrawerOpen(false)}
      />

      <aside className="relative z-10 w-full max-w-md bg-[#FFFDFD] h-full flex flex-col border-l border-[#EADBCB] shadow-2xl">
        <div className="flex items-center justify-between px-6 py-5 border-b border-[#EADBCB] bg-[#FFF5F8]">
          <div className="flex items-center gap-2.5">
            <ShoppingBag className="w-5 h-5 text-[#D6336C]" aria-hidden="true" />
            <h2 className="font-display text-lg font-semibold tracking-tight text-[#23131A]">
              Shopping Bag ({cartCount})
            </h2>
          </div>
          <button
            type="button"
            onClick={() => setCartDrawerOpen(false)}
            aria-label="Close shopping bag"
            className="w-11 h-11 inline-flex items-center justify-center rounded-xl text-[#6D5460] hover:text-[#D6336C] transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-4 divide-y divide-[#F5E6EC]">
          {cart.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center py-16">
              <ShoppingBag className="w-10 h-10 text-[#D4B483] mb-3 stroke-[1.25]" />
              <p className="font-display text-lg font-semibold text-[#23131A] mb-1">
                Your bag is empty
              </p>
              <p className="text-sm text-[#6D5460] mb-6 max-w-xs">
                Explore our new arrivals, drop shoulder essentials, and signature Panjabis.
              </p>
              <Link
                to="/shop"
                onClick={() => setCartDrawerOpen(false)}
                className="btn-pink-lux px-6 py-3 rounded-xl text-sm font-semibold"
              >
                Continue Shopping
              </Link>
            </div>
          ) : (
            cart.map((item) => {
              const catalogProduct = products.find((p) => p.id === item.productId);
              const availableSizes = catalogProduct?.sizes.length
                ? catalogProduct.sizes
                : [item.size];
              const availableColors = catalogProduct?.colors.length
                ? catalogProduct.colors
                : [item.color];

              return (
                <div key={item.key} className="py-4 flex gap-4">
                  <Link
                    to={`/product/${item.productId}`}
                    onClick={() => setCartDrawerOpen(false)}
                    className="w-20 h-24 rounded-xl bg-[#FFF4F7] border border-[#EADBCB] shrink-0 overflow-hidden"
                  >
                    <SafeImage
                      src={item.image}
                      alt={item.name}
                      className="w-full h-full object-cover"
                    />
                  </Link>

                  <div className="flex-1 min-w-0 flex flex-col justify-between">
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <Link
                          to={`/product/${item.productId}`}
                          onClick={() => setCartDrawerOpen(false)}
                          className="text-sm font-semibold text-[#23131A] line-clamp-1 hover:text-[#D6336C]"
                        >
                          {item.name}
                        </Link>
                        <button
                          type="button"
                          onClick={() => removeFromCart(item.key)}
                          aria-label={`Remove ${item.name}`}
                          className="text-[#9A7E8B] hover:text-[#D6336C] p-1 -mr-1 transition-colors"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>

                      <div className="mt-2 flex flex-wrap gap-2">
                        <label className="sr-only" htmlFor={`cart-size-${item.key}`}>
                          Size
                        </label>
                        <select
                          id={`cart-size-${item.key}`}
                          value={item.size}
                          onChange={(e) => updateCartVariant(item.key, e.target.value, item.color)}
                          className="text-xs rounded-lg border border-[#EADBCB] bg-[#FFF9FB] px-2.5 py-1.5 text-[#23131A] focus:outline-none focus:border-[#D6336C]"
                        >
                          {availableSizes.map((sz) => {
                            const st =
                              catalogProduct?.sizeStock && typeof catalogProduct.sizeStock[sz] === 'number'
                                ? catalogProduct.sizeStock[sz]
                                : catalogProduct?.stock ?? item.maxStock;
                            return (
                              <option key={sz} value={sz} disabled={st <= 0}>
                                Size: {sz} {st <= 0 ? '(Out)' : ''}
                              </option>
                            );
                          })}
                        </select>

                        <label className="sr-only" htmlFor={`cart-color-${item.key}`}>
                          Color
                        </label>
                        <select
                          id={`cart-color-${item.key}`}
                          value={item.color}
                          onChange={(e) => updateCartVariant(item.key, item.size, e.target.value)}
                          className="text-xs rounded-lg border border-[#EADBCB] bg-[#FFF9FB] px-2.5 py-1.5 text-[#23131A] focus:outline-none focus:border-[#D6336C]"
                        >
                          {availableColors.map((clr) => (
                            <option key={clr} value={clr}>
                              {clr}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div className="flex items-center justify-between mt-3">
                      <div className="inline-flex items-center rounded-lg border border-[#EADBCB] bg-white">
                        <button
                          type="button"
                          aria-label="Decrease quantity"
                          onClick={() => updateCartQty(item.key, item.qty - 1)}
                          className="w-9 h-9 inline-flex items-center justify-center text-[#23131A] hover:bg-[#FFF0F5]"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        <span className="w-8 text-center text-xs font-mono tabular-nums font-semibold">
                          {item.qty}
                        </span>
                        <button
                          type="button"
                          aria-label="Increase quantity"
                          onClick={() => updateCartQty(item.key, item.qty + 1)}
                          disabled={item.qty >= item.maxStock}
                          className="w-9 h-9 inline-flex items-center justify-center text-[#23131A] hover:bg-[#FFF0F5] disabled:opacity-40"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <div className="text-right font-mono tabular-nums">
                        <span className="text-sm font-bold text-[#D6336C]">
                          {formatBDT(item.price * item.qty)}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {cart.length > 0 && (
          <div className="border-t border-[#EADBCB] p-6 bg-[#FFF5F8] space-y-4">
            <div className="space-y-1.5 text-sm">
              <div className="flex justify-between text-[#6D5460]">
                <span>Subtotal</span>
                <span className="font-mono tabular-nums font-semibold text-[#23131A]">
                  {formatBDT(cartSubtotal)}
                </span>
              </div>
              <div className="flex justify-between text-[#6D5460]">
                <span>Delivery (Inside Dhaka from)</span>
                <span className="font-mono tabular-nums">
                  {formatBDT(estimatedDelivery)}
                </span>
              </div>
              <div className="flex justify-between pt-2 border-t border-[#EADBCB] text-base font-bold text-[#23131A]">
                <span>Estimated Total</span>
                <span className="font-mono tabular-nums text-[#D6336C]">{formatBDT(estimatedTotal)}</span>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setCartDrawerOpen(false);
                  navigate('/checkout');
                }}
                className="btn-pink-lux w-full h-12 rounded-xl text-sm font-semibold tracking-wide"
              >
                Proceed to Checkout
              </button>
              <button
                type="button"
                onClick={() => {
                  setCartDrawerOpen(false);
                  navigate('/shop');
                }}
                className="btn-gold-lux w-full h-11 rounded-xl text-sm font-semibold"
              >
                Continue Shopping
              </button>
            </div>
          </div>
        )}
      </aside>
    </div>
  );
}

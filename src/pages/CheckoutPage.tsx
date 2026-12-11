import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, CheckCircle2, Copy, ExternalLink, Landmark, Lock, MessageCircle, ShieldCheck } from 'lucide-react';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { db, withFirestoreTimeout } from '../lib/firebase';
import { saveOfflineOrder } from '../lib/offlineCatalog';
import {
  BANGLADESH_DISTRICTS,
  BLUEPRINT_LIMITS,
  BLUEPRINT_PATTERNS,
  buildWhatsAppOrderMessage,
  buildWhatsAppOrderUrl,
  formatBDT,
  generateOrderCode,
  getPaymentMethodLabel,
  isValidSafeUrl,
} from '../lib/validation';
import { useStore } from '../context/StoreContext';
import { SafeImage } from '../components/SafeImage';
import { DEFAULT_WHATSAPP_NUMBER, type DeliveryZone, type Order, type PaymentMethod } from '../types';

export function CheckoutPage() {
  const { cart, cartSubtotal, clearCart, products, settings } = useStore();

  const [customerName, setCustomerName] = useState('');
  const [phone, setPhone] = useState('');
  const [altPhone, setAltPhone] = useState('');
  const [district, setDistrict] = useState('Dhaka');
  const [area, setArea] = useState('');
  const [fullAddress, setFullAddress] = useState('');
  const [deliveryInstructions, setDeliveryInstructions] = useState('');
  const [deliveryZone, setDeliveryZone] = useState<DeliveryZone>('inside_dhaka');

  const firstEnabledPayment: PaymentMethod = settings.codEnabled
    ? 'cod'
    : settings.bkashEnabled
      ? 'bkash'
      : settings.nagadEnabled
        ? 'nagad'
        : settings.dbblEnabled
          ? 'dbbl'
          : 'cod';
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>(firstEnabledPayment);
  const [transactionId, setTransactionId] = useState('');
  const [paymentScreenshotUrl, setPaymentScreenshotUrl] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmedOrder, setConfirmedOrder] = useState<Order | null>(null);
  const [copiedMsg, setCopiedMsg] = useState(false);
  const [copiedAccount, setCopiedAccount] = useState(false);

  useEffect(() => {
    if (district === 'Dhaka') {
      setDeliveryZone('inside_dhaka');
    } else {
      setDeliveryZone('outside_dhaka');
    }
  }, [district]);

  useEffect(() => {
    const enabledMap: Record<PaymentMethod, boolean> = {
      cod: settings.codEnabled,
      bkash: settings.bkashEnabled,
      nagad: settings.nagadEnabled,
      dbbl: settings.dbblEnabled,
    };
    if (!enabledMap[paymentMethod]) {
      setPaymentMethod(firstEnabledPayment);
    }
  }, [
    paymentMethod,
    firstEnabledPayment,
    settings.codEnabled,
    settings.bkashEnabled,
    settings.nagadEnabled,
    settings.dbblEnabled,
  ]);

  const deliveryCharge =
    deliveryZone === 'inside_dhaka' ? settings.insideDhakaCharge : settings.outsideDhakaCharge;
  const grandTotal = cartSubtotal + deliveryCharge;

  const stockIssues = useMemo(() => {
    const issues: string[] = [];
    for (const item of cart) {
      const prod = products.find((p) => p.id === item.productId);
      if (!prod || !prod.isActive || prod.status === 'out_of_stock') {
        issues.push(`${item.name} is no longer available.`);
        continue;
      }
      const sizeAvail =
        prod.sizeStock && typeof prod.sizeStock[item.size] === 'number'
          ? prod.sizeStock[item.size]
          : prod.stock;
      if (sizeAvail < item.qty) {
        issues.push(`${item.name} (${item.size}) only has ${sizeAvail} left in stock.`);
      }
    }
    return issues;
  }, [cart, products]);

  const handlePlaceOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (cart.length === 0) {
      setFormError('Your shopping bag is empty.');
      return;
    }
    if (stockIssues.length > 0) {
      setFormError(stockIssues[0]);
      return;
    }

    const cleanName = customerName.trim().slice(0, BLUEPRINT_LIMITS.ORDER_NAME_MAX);
    const cleanPhone = phone.trim().slice(0, BLUEPRINT_LIMITS.PHONE_MAX);
    const cleanAltPhone = altPhone.trim().slice(0, BLUEPRINT_LIMITS.PHONE_MAX);
    const cleanDistrict = district.trim();
    const cleanArea = area.trim();
    const cleanAddress = fullAddress.trim().slice(0, BLUEPRINT_LIMITS.ADDRESS_MAX);
    const cleanInstructions = deliveryInstructions.trim().slice(0, BLUEPRINT_LIMITS.INSTRUCTIONS_MAX);
    const cleanTxn = transactionId.trim().slice(0, BLUEPRINT_LIMITS.TXN_ID_MAX);
    const cleanShot = paymentScreenshotUrl.trim().slice(0, BLUEPRINT_LIMITS.URL_MAX);

    if (cleanName.length < BLUEPRINT_LIMITS.ORDER_NAME_MIN) {
      setFormError('Please enter your full name (at least 2 characters).');
      return;
    }
    if (!BLUEPRINT_PATTERNS.PHONE.test(cleanPhone)) {
      setFormError('Please enter a valid mobile number (e.g. 017XXXXXXXX).');
      return;
    }
    if (cleanArea.length < 2) {
      setFormError('Please enter your City / Area.');
      return;
    }
    if (cleanAddress.length < BLUEPRINT_LIMITS.ADDRESS_MIN) {
      setFormError('Please enter your complete delivery address.');
      return;
    }
    if ((paymentMethod === 'bkash' || paymentMethod === 'nagad' || paymentMethod === 'dbbl') && cleanTxn.length < 4) {
      const label =
        paymentMethod === 'bkash'
          ? 'bKash Transaction ID'
          : paymentMethod === 'nagad'
            ? 'Nagad Transaction ID'
            : 'Dutch-Bangla Bank Transaction Reference Number';
      setFormError(`Please enter your ${label}.`);
      return;
    }
    if (cleanShot && !isValidSafeUrl(cleanShot)) {
      setFormError('Payment screenshot link must be a valid http/https URL.');
      return;
    }

    setSubmitting(true);
    const orderCode = generateOrderCode();
    const orderDocId = `${orderCode}_${Date.now()}`;

    const paymentStatus =
      paymentMethod === 'cod' ? 'Unpaid (COD)' : 'Pending Verification';

    const orderPayload: Omit<Order, 'id'> = {
      orderCode,
      customerName: cleanName,
      phone: cleanPhone,
      altPhone: cleanAltPhone,
      district: cleanDistrict,
      area: cleanArea,
      fullAddress: cleanAddress,
      deliveryInstructions: cleanInstructions,
      deliveryZone,
      items: cart.map((item) => ({
        productId: item.productId,
        sku: item.sku,
        name: item.name,
        image: item.image,
        size: item.size,
        color: item.color,
        qty: item.qty,
        price: item.price,
      })),
      subtotal: cartSubtotal,
      deliveryCharge,
      grandTotal,
      paymentMethod,
      paymentStatus,
      transactionId: paymentMethod === 'cod' ? '' : cleanTxn,
      paymentScreenshotUrl: paymentMethod === 'cod' ? '' : cleanShot,
      orderStatus: 'Pending',
      internalNotes: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    const savedOrder: Order = { ...orderPayload, id: orderDocId };
    const storeWhatsapp = settings.whatsappNumber || DEFAULT_WHATSAPP_NUMBER;
    const whatsappUrl = buildWhatsAppOrderUrl(savedOrder, storeWhatsapp);

    try {
      await withFirestoreTimeout(
        setDoc(doc(db, 'orders', orderDocId), orderPayload),
        4500,
        'Save order'
      );
    } catch (err) {
      saveOfflineOrder(savedOrder);
      console.warn('Firestore order save note:', err instanceof Error ? err.message : err);
    }

    setConfirmedOrder(savedOrder);
    clearCart();
    window.scrollTo({ top: 0, behavior: 'smooth' });
    setSubmitting(false);

    // Immediately open WhatsApp with complete pre-filled order details
    const waLink = document.createElement('a');
    waLink.href = whatsappUrl;
    waLink.target = '_blank';
    waLink.rel = 'noopener noreferrer';
    document.body.appendChild(waLink);
    waLink.click();
    waLink.remove();
  };

  const handleCopyDbblAccount = async () => {
    try {
      await navigator.clipboard.writeText(settings.dbblAccountNumber || '1477348995633');
      setCopiedAccount(true);
      setTimeout(() => setCopiedAccount(false), 2500);
    } catch {
      // Ignore clipboard errors
    }
  };

  if (confirmedOrder) {
    const whatsappUrl = buildWhatsAppOrderUrl(
      confirmedOrder,
      settings.whatsappNumber || DEFAULT_WHATSAPP_NUMBER
    );
    const rawMsg = buildWhatsAppOrderMessage(confirmedOrder);

    const handleCopy = async () => {
      try {
        await navigator.clipboard.writeText(rawMsg);
        setCopiedMsg(true);
        setTimeout(() => setCopiedMsg(false), 2500);
      } catch {
        // Ignore clipboard errors
      }
    };

    return (
      <main className="bg-[#FFF9FB] py-12 min-h-[75vh]">
        <div className="max-w-2xl mx-auto px-4 sm:px-6">
          <div className="rounded-2xl bg-white border border-[#EADBCB] p-7 sm:p-10 space-y-6 shadow-xs">
            <div className="flex items-start gap-4 pb-6 border-b border-[#F4E6EC]">
              <CheckCircle2 className="w-8 h-8 text-[#D6336C] shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <p className="text-xs uppercase tracking-[0.18em] text-[#B08855] font-semibold mb-1">
                  Order Confirmed
                </p>
                <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-[#23131A]">
                  Thank You, {confirmedOrder.customerName}
                </h1>
                <p className="text-sm text-[#6D5460] mt-1">
                  Your Order ID is{' '}
                  <span className="font-mono font-bold text-[#D6336C]">
                    {confirmedOrder.orderCode}
                  </span>
                  . Status: <span className="font-medium">{confirmedOrder.orderStatus}</span> ·{' '}
                  <span>{confirmedOrder.paymentStatus}</span>
                </p>
              </div>
            </div>

            <div className="rounded-xl bg-[#FFF5F8] border border-[#F5C2D4] p-5 space-y-4">
              <div className="flex items-start gap-3">
                <MessageCircle className="w-5 h-5 text-[#D6336C] shrink-0 mt-0.5" aria-hidden="true" />
                <div className="text-sm text-[#5A424D] space-y-1">
                  <p className="font-semibold text-[#23131A]">
                    WhatsApp Order Dispatch
                  </p>
                  <p>
                    Your order details have been sent to WhatsApp. If WhatsApp did not open automatically, tap below:
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap gap-3">
                <a
                  href={whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn-pink-lux inline-flex items-center justify-center gap-2 px-6 h-11 rounded-xl text-sm font-semibold"
                >
                  <MessageCircle className="w-4 h-4" aria-hidden="true" />
                  <span>Open WhatsApp</span>
                  <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                </a>

                <button
                  type="button"
                  onClick={handleCopy}
                  className="btn-gold-lux inline-flex items-center justify-center gap-2 px-4 h-11 rounded-xl text-xs font-semibold"
                >
                  <Copy className="w-3.5 h-3.5 text-[#D6336C]" aria-hidden="true" />
                  <span>{copiedMsg ? 'Copied!' : 'Copy Order Text'}</span>
                </button>
              </div>
            </div>

            <div className="space-y-4">
              <h2 className="text-xs uppercase tracking-[0.16em] font-semibold text-[#B08855]">
                Purchase Summary
              </h2>
              <div className="divide-y divide-[#F4E6EC] border border-[#EADBCB] rounded-xl overflow-hidden">
                {confirmedOrder.items.map((item, idx) => (
                  <div key={idx} className="p-3.5 flex items-center justify-between gap-4 text-sm">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-12 h-14 rounded-lg bg-[#FFF4F7] shrink-0 overflow-hidden">
                        <SafeImage src={item.image} alt={item.name} className="w-full h-full object-cover" />
                      </div>
                      <div className="min-w-0">
                        <p className="font-medium text-[#23131A] truncate">{item.name}</p>
                        <p className="text-xs text-[#7E6370]">
                          Size: {item.size} · Color: {item.color} · Qty: {item.qty}
                        </p>
                      </div>
                    </div>
                    <span className="font-mono tabular-nums font-semibold text-[#D6336C] shrink-0">
                      {formatBDT(item.price * item.qty)}
                    </span>
                  </div>
                ))}
              </div>

              <div className="space-y-1.5 text-sm pt-2">
                <div className="flex justify-between text-[#6D5460]">
                  <span>Subtotal</span>
                  <span className="font-mono tabular-nums">{formatBDT(confirmedOrder.subtotal)}</span>
                </div>
                <div className="flex justify-between text-[#6D5460]">
                  <span>
                    Delivery ({confirmedOrder.deliveryZone === 'inside_dhaka' ? 'Inside Dhaka' : 'Outside Dhaka'})
                  </span>
                  <span className="font-mono tabular-nums">
                    {formatBDT(confirmedOrder.deliveryCharge)}
                  </span>
                </div>
                <div className="flex justify-between text-base font-bold text-[#23131A] pt-2 border-t border-[#EADBCB]">
                  <span>Grand Total</span>
                  <span className="font-mono tabular-nums text-[#D6336C]">{formatBDT(confirmedOrder.grandTotal)}</span>
                </div>
              </div>

              <div className="text-xs text-[#5A424D] bg-[#FFF9FB] p-4 rounded-xl border border-[#EADBCB] space-y-1.5">
                <p>
                  <strong>Delivery To:</strong> {confirmedOrder.customerName} ({confirmedOrder.phone})
                </p>
                <p>
                  {confirmedOrder.fullAddress}, {confirmedOrder.area}, {confirmedOrder.district}
                </p>
                <p>
                  <strong>Payment Method:</strong> {getPaymentMethodLabel(confirmedOrder.paymentMethod)}
                  {confirmedOrder.transactionId
                    ? ` · ${
                        confirmedOrder.paymentMethod === 'dbbl' ? 'Reference No' : 'Txn ID'
                      }: ${confirmedOrder.transactionId}`
                    : ''}
                </p>
                <p>
                  <strong>Payment Status:</strong>{' '}
                  <span className="inline-block px-2 py-0.5 rounded-md bg-amber-100 text-amber-900 font-semibold">
                    {confirmedOrder.paymentStatus}
                  </span>
                </p>
                {confirmedOrder.paymentStatus === 'Pending Verification' && (
                  <p className="text-[11px] text-[#7E6370] pt-0.5">
                    Your transfer reference has been recorded. Our billing team will manually verify the payment before dispatch.
                  </p>
                )}
              </div>
            </div>

            <div className="pt-2 flex justify-between items-center">
              <Link
                to="/shop"
                className="btn-pink-lux px-6 h-11 rounded-xl inline-flex items-center text-sm font-semibold"
              >
                Continue Shopping
              </Link>
              <Link to="/" className="text-xs text-[#6D5460] hover:text-[#D6336C] underline">
                Back to Homepage
              </Link>
            </div>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="bg-[#FFF9FB] py-8 sm:py-10 min-h-screen">
      <div className="max-w-[1240px] mx-auto px-4 sm:px-6 lg:px-8">
        <div className="mb-8 pb-5 border-b border-[#EADBCB] flex items-center justify-between gap-4">
          <div>
            <p className="text-xs uppercase tracking-[0.18em] text-[#B08855] font-semibold mb-1">
              Express Guest Checkout
            </p>
            <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-[#23131A]">
              Complete Your Order
            </h1>
          </div>
          <div className="hidden sm:flex items-center gap-1.5 text-xs text-[#6D5460]">
            <Lock className="w-3.5 h-3.5 text-[#B08855]" aria-hidden="true" />
            <span>No account required</span>
          </div>
        </div>

        {cart.length === 0 ? (
          <div className="rounded-2xl bg-white border border-[#EADBCB] p-12 text-center">
            <h2 className="font-display text-xl font-semibold mb-2">Your shopping bag is empty</h2>
            <p className="text-sm text-[#6D5460] mb-6">
              Add items to your bag before proceeding to checkout.
            </p>
            <Link
              to="/shop"
              className="btn-pink-lux inline-flex items-center px-6 h-11 rounded-xl text-sm font-semibold"
            >
              Explore Collection
            </Link>
          </div>
        ) : (
          <form
            onSubmit={handlePlaceOrder}
            className="grid grid-cols-1 lg:grid-cols-[1.15fr_0.85fr] gap-8 items-start"
          >
            {/* Left: Customer & Payment Form */}
            <div className="space-y-6">
              <section className="rounded-2xl bg-white border border-[#EADBCB] p-6 sm:p-8 space-y-5">
                <h2 className="font-display text-lg font-semibold text-[#23131A]">
                  1. Customer &amp; Delivery Details
                </h2>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="sm:col-span-2">
                    <label htmlFor="chk-name" className="block text-xs font-semibold text-[#5A424D] mb-1.5">
                      Full Name <span className="text-[#D6336C]">*</span>
                    </label>
                    <input
                      id="chk-name"
                      type="text"
                      required
                      maxLength={BLUEPRINT_LIMITS.ORDER_NAME_MAX}
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      placeholder="e.g. Tanvir Ahmed"
                      className="w-full h-11 px-3.5 rounded-xl border border-[#EADBCB] text-base sm:text-sm focus:outline-none focus:border-[#D6336C]"
                    />
                  </div>

                  <div>
                    <label htmlFor="chk-phone" className="block text-xs font-semibold text-[#5A424D] mb-1.5">
                      Mobile Number <span className="text-[#D6336C]">*</span>
                    </label>
                    <input
                      id="chk-phone"
                      type="tel"
                      required
                      maxLength={BLUEPRINT_LIMITS.PHONE_MAX}
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="01XXXXXXXXX"
                      className="w-full h-11 px-3.5 rounded-xl border border-[#EADBCB] text-base sm:text-sm focus:outline-none focus:border-[#D6336C]"
                    />
                  </div>

                  <div>
                    <label htmlFor="chk-alt-phone" className="block text-xs font-semibold text-[#5A424D] mb-1.5">
                      Alternative Mobile (Optional)
                    </label>
                    <input
                      id="chk-alt-phone"
                      type="tel"
                      maxLength={BLUEPRINT_LIMITS.PHONE_MAX}
                      value={altPhone}
                      onChange={(e) => setAltPhone(e.target.value)}
                      placeholder="Optional backup phone"
                      className="w-full h-11 px-3.5 rounded-xl border border-[#EADBCB] text-base sm:text-sm focus:outline-none focus:border-[#D6336C]"
                    />
                  </div>

                  <div>
                    <label htmlFor="chk-district" className="block text-xs font-semibold text-[#5A424D] mb-1.5">
                      District <span className="text-[#D6336C]">*</span>
                    </label>
                    <select
                      id="chk-district"
                      value={district}
                      onChange={(e) => setDistrict(e.target.value)}
                      className="w-full h-11 px-3 rounded-xl border border-[#EADBCB] bg-white text-base sm:text-sm focus:outline-none focus:border-[#D6336C]"
                    >
                      {BANGLADESH_DISTRICTS.map((d) => (
                        <option key={d} value={d}>
                          {d}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label htmlFor="chk-area" className="block text-xs font-semibold text-[#5A424D] mb-1.5">
                      City / Area <span className="text-[#D6336C]">*</span>
                    </label>
                    <input
                      id="chk-area"
                      type="text"
                      required
                      maxLength={100}
                      value={area}
                      onChange={(e) => setArea(e.target.value)}
                      placeholder="e.g. Banani / Dhanmondi"
                      className="w-full h-11 px-3.5 rounded-xl border border-[#EADBCB] text-base sm:text-sm focus:outline-none focus:border-[#D6336C]"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label htmlFor="chk-address" className="block text-xs font-semibold text-[#5A424D] mb-1.5">
                      Full Delivery Address <span className="text-[#D6336C]">*</span>
                    </label>
                    <textarea
                      id="chk-address"
                      rows={2}
                      required
                      maxLength={BLUEPRINT_LIMITS.ADDRESS_MAX}
                      value={fullAddress}
                      onChange={(e) => setFullAddress(e.target.value)}
                      placeholder="House, Road, Floor, Flat, Landmark..."
                      className="w-full p-3.5 rounded-xl border border-[#EADBCB] text-base sm:text-sm focus:outline-none focus:border-[#D6336C]"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label htmlFor="chk-instructions" className="block text-xs font-semibold text-[#5A424D] mb-1.5">
                      Delivery Instructions (Optional)
                    </label>
                    <input
                      id="chk-instructions"
                      type="text"
                      maxLength={BLUEPRINT_LIMITS.INSTRUCTIONS_MAX}
                      value={deliveryInstructions}
                      onChange={(e) => setDeliveryInstructions(e.target.value)}
                      placeholder="e.g. Call before arrival"
                      className="w-full h-11 px-3.5 rounded-xl border border-[#EADBCB] text-base sm:text-sm focus:outline-none focus:border-[#D6336C]"
                    />
                  </div>
                </div>
              </section>

              <section className="rounded-2xl bg-white border border-[#EADBCB] p-6 sm:p-8 space-y-4">
                <h2 className="font-display text-lg font-semibold text-[#23131A]">2. Delivery Zone</h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setDeliveryZone('inside_dhaka')}
                    className={`p-4 rounded-xl border text-left transition-all ${
                      deliveryZone === 'inside_dhaka'
                        ? 'border-[#D6336C] bg-[#FFF5F8] ring-1 ring-[#D6336C]'
                        : 'border-[#EADBCB] hover:border-[#D6336C]/60'
                    }`}
                  >
                    <div className="flex items-center justify-between font-semibold text-sm">
                      <span>Inside Dhaka</span>
                      <span className="font-mono tabular-nums text-[#D6336C]">
                        {formatBDT(settings.insideDhakaCharge)}
                      </span>
                    </div>
                    <p className="text-xs text-[#7E6370] mt-1">Estimated 24–48 hours</p>
                  </button>

                  <button
                    type="button"
                    onClick={() => setDeliveryZone('outside_dhaka')}
                    className={`p-4 rounded-xl border text-left transition-all ${
                      deliveryZone === 'outside_dhaka'
                        ? 'border-[#D6336C] bg-[#FFF5F8] ring-1 ring-[#D6336C]'
                        : 'border-[#EADBCB] hover:border-[#D6336C]/60'
                    }`}
                  >
                    <div className="flex items-center justify-between font-semibold text-sm">
                      <span>Outside Dhaka</span>
                      <span className="font-mono tabular-nums text-[#D6336C]">
                        {formatBDT(settings.outsideDhakaCharge)}
                      </span>
                    </div>
                    <p className="text-xs text-[#7E6370] mt-1">Estimated 2–4 business days</p>
                  </button>
                </div>
              </section>

              <section className="rounded-2xl bg-white border border-[#EADBCB] p-6 sm:p-8 space-y-4">
                <h2 className="font-display text-lg font-semibold text-[#23131A]">3. Payment Method</h2>

                <div className="space-y-3">
                  {settings.codEnabled && (
                    <label
                      className={`flex items-start gap-3 p-4 rounded-xl border cursor-pointer ${
                        paymentMethod === 'cod'
                          ? 'border-[#D6336C] bg-[#FFF5F8]'
                          : 'border-[#EADBCB] hover:border-[#D6336C]/50'
                      }`}
                    >
                      <input
                        type="radio"
                        name="paymentMethod"
                        checked={paymentMethod === 'cod'}
                        onChange={() => setPaymentMethod('cod')}
                        className="mt-1 accent-[#D6336C]"
                      />
                      <div>
                        <span className="block text-sm font-semibold text-[#23131A]">
                          Cash on Delivery (COD)
                        </span>
                        <span className="block text-xs text-[#7E6370] mt-0.5">
                          Pay in cash when your parcel arrives at your doorstep.
                        </span>
                      </div>
                    </label>
                  )}

                  {settings.bkashEnabled && (
                    <div
                      className={`rounded-xl border overflow-hidden ${
                        paymentMethod === 'bkash' ? 'border-[#D6336C] bg-[#FFF5F8]' : 'border-[#EADBCB]'
                      }`}
                    >
                      <label className="flex items-start gap-3 p-4 cursor-pointer">
                        <input
                          type="radio"
                          name="paymentMethod"
                          checked={paymentMethod === 'bkash'}
                          onChange={() => setPaymentMethod('bkash')}
                          className="mt-1 accent-[#D6336C]"
                        />
                        <div>
                          <span className="block text-sm font-semibold text-[#23131A]">
                            bKash Manual Payment
                          </span>
                          <span className="block text-xs text-[#7E6370] mt-0.5">
                            bKash Number: <strong className="font-mono text-[#D6336C]">{settings.bkashNumber}</strong>
                          </span>
                        </div>
                      </label>

                      {paymentMethod === 'bkash' && (
                        <div className="px-4 pb-4 pt-3 border-t border-[#EADBCB] space-y-3 bg-white">
                          <p className="text-xs text-[#5A424D] leading-relaxed">
                            {settings.bkashInstructions}
                          </p>
                          <div>
                            <label htmlFor="bkash-txn" className="block text-xs font-medium text-[#5A424D] mb-1">
                              bKash Transaction ID <span className="text-[#D6336C]">*</span>
                            </label>
                            <input
                              id="bkash-txn"
                              type="text"
                              required
                              maxLength={BLUEPRINT_LIMITS.TXN_ID_MAX}
                              value={transactionId}
                              onChange={(e) => setTransactionId(e.target.value)}
                              placeholder="e.g. 9K7A4BC2X1"
                              className="w-full h-11 px-3 rounded-xl border border-[#EADBCB] text-base sm:text-sm font-mono focus:outline-none focus:border-[#D6336C]"
                            />
                          </div>
                          <div>
                            <label htmlFor="bkash-shot" className="block text-xs font-medium text-[#5A424D] mb-1">
                              Payment Screenshot Link (Optional)
                            </label>
                            <input
                              id="bkash-shot"
                              type="url"
                              maxLength={BLUEPRINT_LIMITS.URL_MAX}
                              value={paymentScreenshotUrl}
                              onChange={(e) => setPaymentScreenshotUrl(e.target.value)}
                              placeholder="https://..."
                              className="w-full h-11 px-3 rounded-xl border border-[#EADBCB] text-base sm:text-sm focus:outline-none focus:border-[#D6336C]"
                            />
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {settings.nagadEnabled && (
                    <div
                      className={`rounded-xl border overflow-hidden ${
                        paymentMethod === 'nagad' ? 'border-[#D6336C] bg-[#FFF5F8]' : 'border-[#EADBCB]'
                      }`}
                    >
                      <label className="flex items-start gap-3 p-4 cursor-pointer">
                        <input
                          type="radio"
                          name="paymentMethod"
                          checked={paymentMethod === 'nagad'}
                          onChange={() => setPaymentMethod('nagad')}
                          className="mt-1 accent-[#D6336C]"
                        />
                        <div>
                          <span className="block text-sm font-semibold text-[#23131A]">
                            Nagad Manual Payment
                          </span>
                          <span className="block text-xs text-[#7E6370] mt-0.5">
                            Nagad Number: <strong className="font-mono text-[#D6336C]">{settings.nagadNumber}</strong>
                          </span>
                        </div>
                      </label>

                      {paymentMethod === 'nagad' && (
                        <div className="px-4 pb-4 pt-3 border-t border-[#EADBCB] space-y-3 bg-white">
                          <p className="text-xs text-[#5A424D] leading-relaxed">
                            {settings.nagadInstructions}
                          </p>
                          <div>
                            <label htmlFor="nagad-txn" className="block text-xs font-medium text-[#5A424D] mb-1">
                              Nagad Transaction ID <span className="text-[#D6336C]">*</span>
                            </label>
                            <input
                              id="nagad-txn"
                              type="text"
                              required
                              maxLength={BLUEPRINT_LIMITS.TXN_ID_MAX}
                              value={transactionId}
                              onChange={(e) => setTransactionId(e.target.value)}
                              placeholder="e.g. 72AB89C1"
                              className="w-full h-11 px-3 rounded-xl border border-[#EADBCB] text-base sm:text-sm font-mono focus:outline-none focus:border-[#D6336C]"
                            />
                          </div>
                          <div>
                            <label htmlFor="nagad-shot" className="block text-xs font-medium text-[#5A424D] mb-1">
                              Payment Screenshot Link (Optional)
                            </label>
                            <input
                              id="nagad-shot"
                              type="url"
                              maxLength={BLUEPRINT_LIMITS.URL_MAX}
                              value={paymentScreenshotUrl}
                              onChange={(e) => setPaymentScreenshotUrl(e.target.value)}
                              placeholder="https://..."
                              className="w-full h-11 px-3 rounded-xl border border-[#EADBCB] text-base sm:text-sm focus:outline-none focus:border-[#D6336C]"
                            />
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {settings.dbblEnabled && (
                    <div
                      className={`rounded-xl border overflow-hidden transition-colors ${
                        paymentMethod === 'dbbl' ? 'border-[#D6336C] bg-[#FFF5F8]' : 'border-[#EADBCB]'
                      }`}
                    >
                      <label className="flex items-start gap-3 p-4 cursor-pointer">
                        <input
                          type="radio"
                          name="paymentMethod"
                          checked={paymentMethod === 'dbbl'}
                          onChange={() => setPaymentMethod('dbbl')}
                          className="mt-1 accent-[#D6336C]"
                        />
                        <div className="flex-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-semibold text-[#23131A]">
                              Dutch-Bangla Bank (DBBL) — Bank Transfer
                            </span>
                            <span className="text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-md bg-white border border-[#EADBCB] text-[#B08855]">
                              BDT (৳)
                            </span>
                          </div>
                          <span className="block text-xs text-[#7E6370] mt-0.5">
                            {settings.dbblBankName} · A/C:{' '}
                            <strong className="font-mono text-[#D6336C]">
                              {settings.dbblAccountNumber}
                            </strong>
                          </span>
                        </div>
                      </label>

                      {paymentMethod === 'dbbl' && (
                        <div className="px-4 pb-5 pt-4 border-t border-[#EADBCB] space-y-4 bg-white">
                          <div className="rounded-xl border border-[#EADBCB] bg-[#FFF9FB] p-4 space-y-3">
                            <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#F4E6EC]">
                              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-[#B08855]">
                                <Landmark className="w-4 h-4 text-[#D6336C]" aria-hidden="true" />
                                <span>Bank Transfer Account Details</span>
                              </div>
                              <span className="text-[11px] font-medium text-[#6D5460]">
                                Currency: BDT (৳)
                              </span>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                              <div>
                                <p className="text-[#7E6370]">Bank</p>
                                <p className="font-semibold text-[#23131A] text-sm mt-0.5">
                                  {settings.dbblBankName}
                                </p>
                              </div>
                              <div>
                                <p className="text-[#7E6370]">Account Type</p>
                                <p className="font-semibold text-[#23131A] text-sm mt-0.5">
                                  {settings.dbblAccountType}
                                </p>
                              </div>
                            </div>

                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-[#F4E6EC]">
                              <div>
                                <p className="text-xs text-[#7E6370]">Account Number</p>
                                <p className="font-mono text-base sm:text-lg font-bold tracking-wider text-[#D6336C]">
                                  {settings.dbblAccountNumber}
                                </p>
                              </div>
                              <button
                                type="button"
                                onClick={handleCopyDbblAccount}
                                className="btn-gold-lux inline-flex items-center justify-center gap-2 px-4 h-10 rounded-xl text-xs font-semibold shrink-0"
                              >
                                {copiedAccount ? (
                                  <>
                                    <Check className="w-3.5 h-3.5 text-emerald-700" aria-hidden="true" />
                                    <span>Account Copied!</span>
                                  </>
                                ) : (
                                  <>
                                    <Copy className="w-3.5 h-3.5 text-[#D6336C]" aria-hidden="true" />
                                    <span>Copy Account Number</span>
                                  </>
                                )}
                              </button>
                            </div>
                          </div>

                          <div className="rounded-xl bg-[#FFF5F8] border border-[#F5C2D4] p-3.5">
                            <p className="text-xs sm:text-[13px] text-[#3B212C] leading-relaxed font-medium">
                              {settings.dbblInstructions}
                            </p>
                          </div>

                          <div>
                            <label htmlFor="dbbl-txn" className="block text-xs font-semibold text-[#5A424D] mb-1.5">
                              Transaction Reference Number <span className="text-[#D6336C]">*</span>
                            </label>
                            <input
                              id="dbbl-txn"
                              type="text"
                              required
                              maxLength={BLUEPRINT_LIMITS.TXN_ID_MAX}
                              value={transactionId}
                              onChange={(e) => setTransactionId(e.target.value)}
                              placeholder="Enter your bank transfer reference number"
                              className="w-full h-11 px-3.5 rounded-xl border border-[#EADBCB] text-base sm:text-sm font-mono focus:outline-none focus:border-[#D6336C]"
                            />
                          </div>

                          <div>
                            <label htmlFor="dbbl-shot" className="block text-xs font-medium text-[#5A424D] mb-1">
                              Transfer Receipt Link (Optional)
                            </label>
                            <input
                              id="dbbl-shot"
                              type="url"
                              maxLength={BLUEPRINT_LIMITS.URL_MAX}
                              value={paymentScreenshotUrl}
                              onChange={(e) => setPaymentScreenshotUrl(e.target.value)}
                              placeholder="https://..."
                              className="w-full h-11 px-3 rounded-xl border border-[#EADBCB] text-base sm:text-sm focus:outline-none focus:border-[#D6336C]"
                            />
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </section>
            </div>

            {/* Right: Order Summary */}
            <aside className="rounded-2xl bg-white border border-[#EADBCB] p-6 sm:p-8 space-y-6 lg:sticky lg:top-24">
              <h2 className="font-display text-lg font-semibold border-b border-[#F4E6EC] pb-4 text-[#23131A]">
                Order Summary
              </h2>

              <div className="space-y-4 max-h-80 overflow-y-auto pr-1 divide-y divide-[#F4E6EC]">
                {cart.map((item) => (
                  <div key={item.key} className="pt-3 first:pt-0 flex items-center gap-3.5">
                    <div className="w-16 h-20 rounded-xl bg-[#FFF4F7] border border-[#EADBCB] shrink-0 overflow-hidden">
                      <SafeImage src={item.image} alt={item.name} className="w-full h-full object-cover" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-[#23131A] truncate">{item.name}</p>
                      <p className="text-xs text-[#7E6370] mt-0.5">
                        Size: {item.size} · {item.color} · Qty: {item.qty}
                      </p>
                    </div>
                    <span className="text-sm font-mono tabular-nums font-semibold text-[#D6336C] shrink-0">
                      {formatBDT(item.price * item.qty)}
                    </span>
                  </div>
                ))}
              </div>

              <div className="space-y-2 text-sm border-t border-[#EADBCB] pt-4">
                <div className="flex justify-between text-[#6D5460]">
                  <span>Subtotal</span>
                  <span className="font-mono tabular-nums font-medium text-[#23131A]">
                    {formatBDT(cartSubtotal)}
                  </span>
                </div>
                <div className="flex justify-between text-[#6D5460]">
                  <span>
                    Delivery ({deliveryZone === 'inside_dhaka' ? 'Inside Dhaka' : 'Outside Dhaka'})
                  </span>
                  <span className="font-mono tabular-nums font-medium text-[#23131A]">
                    {formatBDT(deliveryCharge)}
                  </span>
                </div>
                <div className="flex justify-between text-lg font-bold text-[#23131A] pt-3 border-t border-[#EADBCB]">
                  <span>Grand Total</span>
                  <span className="font-mono tabular-nums text-[#D6336C]">{formatBDT(grandTotal)}</span>
                </div>
              </div>

              {stockIssues.length > 0 && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 space-y-1">
                  {stockIssues.map((msg, i) => (
                    <p key={i}>{msg}</p>
                  ))}
                </div>
              )}

              {formError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 font-medium">
                  {formError}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting || stockIssues.length > 0}
                className="btn-pink-lux w-full h-12 rounded-xl text-sm font-semibold tracking-wide disabled:opacity-50"
              >
                {submitting
                  ? 'Placing Order...'
                  : paymentMethod === 'dbbl'
                    ? `Place Order — ${formatBDT(grandTotal)}`
                    : `Confirm Order & Send on WhatsApp — ${formatBDT(grandTotal)}`}
              </button>

              <div className="flex items-start gap-2 text-xs text-[#6D5460]">
                <ShieldCheck className="w-4 h-4 shrink-0 text-[#B08855] mt-0.5" aria-hidden="true" />
                <span>
                  Clicking confirm saves your order and immediately opens WhatsApp with your full order code and details.
                </span>
              </div>
            </aside>
          </form>
        )}
      </div>
    </main>
  );
}

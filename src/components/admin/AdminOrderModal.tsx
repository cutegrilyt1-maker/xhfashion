import { useState } from 'react';
import { doc, getDoc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { CheckCircle2, X, XCircle } from 'lucide-react';
import { db, withFirestoreTimeout } from '../../lib/firebase';
import { isOfflineTimeoutOrUnavailableError, saveOfflineOrder } from '../../lib/offlineCatalog';
import { useStore } from '../../context/StoreContext';
import { formatBDT, getPaymentMethodLabel } from '../../lib/validation';
import type { Order, OrderStatus, PaymentStatus, Product } from '../../types';

interface AdminOrderModalProps {
  order: Order;
  onClose: () => void;
  onUpdated: () => Promise<void>;
}

const ORDER_STATUSES: OrderStatus[] = [
  'Pending',
  'Confirmed',
  'Processing',
  'Shipped',
  'Delivered',
  'Cancelled',
];

const PAYMENT_STATUSES: PaymentStatus[] = [
  'Unpaid (COD)',
  'Pending Verification',
  'Verified',
  'Rejected',
  'Failed',
];

export function AdminOrderModal({ order, onClose, onUpdated }: AdminOrderModalProps) {
  const { firestoreConnected } = useStore();
  const [orderStatus, setOrderStatus] = useState<OrderStatus>(order.orderStatus);
  const [paymentStatus, setPaymentStatus] = useState<PaymentStatus>(order.paymentStatus);
  const [internalNotes, setInternalNotes] = useState(order.internalNotes || '');
  const [deductStock, setDeductStock] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);

    const updatedOrder: Order = {
      ...order,
      orderStatus,
      paymentStatus,
      internalNotes: internalNotes.trim().slice(0, 1000),
    };

    try {
      if (!firestoreConnected) {
        saveOfflineOrder(updatedOrder);
        await onUpdated();
        onClose();
        return;
      }

      const { id, ...orderRest } = updatedOrder;
      await withFirestoreTimeout(
        setDoc(
          doc(db, 'orders', id),
          {
            ...orderRest,
            createdAt: order.createdAt || serverTimestamp(),
            updatedAt: serverTimestamp(),
          },
          { merge: true }
        ),
        6000,
        'Update order'
      );

      if (deductStock && orderStatus === 'Confirmed' && order.orderStatus === 'Pending') {
        for (const item of order.items) {
          const prodRef = doc(db, 'products', item.productId);
          const prodSnap = await withFirestoreTimeout(getDoc(prodRef), 4500, 'Read product stock');
          if (prodSnap.exists()) {
            const p = prodSnap.data() as Omit<Product, 'id'>;
            const currentSizeStock = { ...(p.sizeStock || {}) };
            if (typeof currentSizeStock[item.size] === 'number') {
              currentSizeStock[item.size] = Math.max(0, currentSizeStock[item.size] - item.qty);
            }
            const nextTotalStock = Math.max(0, (p.stock || 0) - item.qty);
            await withFirestoreTimeout(
              updateDoc(prodRef, {
                sizeStock: currentSizeStock,
                stock: nextTotalStock,
                status: nextTotalStock === 0 ? 'out_of_stock' : p.status,
                updatedAt: serverTimestamp(),
              }),
              4500,
              'Deduct stock'
            );
          }
        }
      }

      await onUpdated();
      onClose();
    } catch (err) {
      if (isOfflineTimeoutOrUnavailableError(err)) {
        saveOfflineOrder(updatedOrder);
        await onUpdated();
        onClose();
        return;
      }
      setError(err instanceof Error ? err.message : 'Failed to update order.');
    } finally {
      setSaving(false);
    }
  };

  const handleQuickPaymentAction = async (nextStatus: 'Verified' | 'Rejected') => {
    setSaving(true);
    setError(null);
    setPaymentStatus(nextStatus);

    const updatedOrder: Order = {
      ...order,
      paymentStatus: nextStatus,
      orderStatus,
      internalNotes: internalNotes.trim().slice(0, 1000),
    };

    try {
      if (!firestoreConnected) {
        saveOfflineOrder(updatedOrder);
        await onUpdated();
        onClose();
        return;
      }
      const { id, ...orderRest } = updatedOrder;
      await withFirestoreTimeout(
        setDoc(
          doc(db, 'orders', id),
          {
            ...orderRest,
            createdAt: order.createdAt || serverTimestamp(),
            updatedAt: serverTimestamp(),
          },
          { merge: true }
        ),
        6000,
        'Verify payment'
      );
      await onUpdated();
      onClose();
    } catch (err) {
      if (isOfflineTimeoutOrUnavailableError(err)) {
        saveOfflineOrder(updatedOrder);
        await onUpdated();
        onClose();
        return;
      }
      setError(err instanceof Error ? err.message : `Failed to mark payment as ${nextStatus}.`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#23131A]/50 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`Order ${order.orderCode}`}
    >
      <div className="rounded-2xl bg-white border border-[#EADBCB] max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6 sm:p-8 space-y-6 shadow-2xl">
        <div className="flex items-start justify-between border-b border-[#F4E6EC] pb-4">
          <div>
            <p className="text-xs uppercase tracking-[0.16em] text-[#B08855] font-semibold">
              Order Management
            </p>
            <h2 className="font-display text-xl font-semibold font-mono text-[#23131A]">{order.orderCode}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="w-10 h-10 rounded-xl inline-flex items-center justify-center text-[#6D5460] hover:text-[#D6336C]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs bg-[#FFF9FB] rounded-xl border border-[#EADBCB] p-4">
          <div className="space-y-1">
            <p className="text-[#B08855] uppercase tracking-wider font-semibold">Customer</p>
            <p className="font-semibold text-sm text-[#23131A]">{order.customerName}</p>
            <p className="font-mono">{order.phone}</p>
            {order.altPhone && <p className="font-mono text-[#6D5460]">Alt: {order.altPhone}</p>}
          </div>
          <div className="space-y-1">
            <p className="text-[#B08855] uppercase tracking-wider font-semibold">Delivery Address</p>
            <p className="text-[#23131A]">{order.fullAddress}</p>
            <p className="text-[#6D5460]">
              {order.area}, {order.district} (
              {order.deliveryZone === 'inside_dhaka' ? 'Inside Dhaka' : 'Outside Dhaka'})
            </p>
            {order.deliveryInstructions && (
              <p className="text-[#7E6370] italic">Note: {order.deliveryInstructions}</p>
            )}
          </div>
        </div>

        <div className="space-y-2">
          <h3 className="text-xs uppercase tracking-[0.14em] font-semibold text-[#B08855]">
            Purchased Items
          </h3>
          <div className="rounded-xl border border-[#EADBCB] divide-y divide-[#F4E6EC]">
            {order.items.map((item, idx) => (
              <div key={idx} className="p-3 flex items-center justify-between gap-4 text-xs">
                <div>
                  <p className="font-semibold text-[#23131A]">{item.name}</p>
                  <p className="text-[#7E6370]">
                    SKU: {item.sku} · Size: {item.size} · Color: {item.color} · Qty: {item.qty}
                  </p>
                </div>
                <span className="font-mono tabular-nums font-semibold text-[#D6336C]">
                  {formatBDT(item.price * item.qty)}
                </span>
              </div>
            ))}
          </div>

          <div className="flex justify-end gap-6 text-xs pt-2 font-mono tabular-nums">
            <span>Subtotal: {formatBDT(order.subtotal)}</span>
            <span>Delivery: {formatBDT(order.deliveryCharge)}</span>
            <span className="font-bold text-sm text-[#D6336C]">
              Total: {formatBDT(order.grandTotal)}
            </span>
          </div>
        </div>

        <div className="rounded-xl border border-[#EADBCB] p-4 text-xs space-y-2 bg-[#FFF9FB]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p>
              <strong>Method:</strong> {getPaymentMethodLabel(order.paymentMethod)}
            </p>
            <span
              className={`px-2.5 py-0.5 rounded-md font-semibold ${
                paymentStatus === 'Verified'
                  ? 'bg-emerald-100 text-emerald-800'
                  : paymentStatus === 'Rejected' || paymentStatus === 'Failed'
                    ? 'bg-rose-100 text-rose-800'
                    : 'bg-amber-100 text-amber-900'
              }`}
            >
              {paymentStatus}
            </span>
          </div>
          {order.transactionId && (
            <p>
              <strong>
                {order.paymentMethod === 'dbbl'
                  ? 'Transaction Reference Number:'
                  : 'Transaction ID:'}
              </strong>{' '}
              <span className="font-mono font-semibold text-[#D6336C] select-all">
                {order.transactionId}
              </span>
            </p>
          )}
          {order.paymentScreenshotUrl && (
            <p>
              <strong>Receipt / Screenshot URL:</strong>{' '}
              <a
                href={order.paymentScreenshotUrl}
                target="_blank"
                rel="noreferrer"
                className="underline text-[#D6336C]"
              >
                View Payment Proof
              </a>
            </p>
          )}
          {order.paymentMethod !== 'cod' && (
            <div className="pt-2 flex flex-wrap gap-2 border-t border-[#F4E6EC]">
              <button
                type="button"
                disabled={saving}
                onClick={() => handleQuickPaymentAction('Verified')}
                className="inline-flex items-center gap-1.5 px-3.5 h-9 rounded-lg bg-emerald-600 text-white font-semibold hover:bg-emerald-700 disabled:opacity-50 transition-colors"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Verify Payment</span>
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => handleQuickPaymentAction('Rejected')}
                className="inline-flex items-center gap-1.5 px-3.5 h-9 rounded-lg bg-rose-600 text-white font-semibold hover:bg-rose-700 disabled:opacity-50 transition-colors"
              >
                <XCircle className="w-3.5 h-3.5" />
                <span>Reject Payment</span>
              </button>
            </div>
          )}
        </div>

        <form onSubmit={handleSave} className="space-y-4 border-t border-[#F4E6EC] pt-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#5A424D] mb-1">Order Status</label>
              <select
                value={orderStatus}
                onChange={(e) => setOrderStatus(e.target.value as OrderStatus)}
                className="w-full h-11 px-3 rounded-xl border border-[#EADBCB] bg-white text-sm focus:outline-none focus:border-[#D6336C]"
              >
                {ORDER_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#5A424D] mb-1">
                Payment Verification
              </label>
              <select
                value={paymentStatus}
                onChange={(e) => setPaymentStatus(e.target.value as PaymentStatus)}
                className="w-full h-11 px-3 rounded-xl border border-[#EADBCB] bg-white text-sm focus:outline-none focus:border-[#D6336C]"
              >
                {PAYMENT_STATUSES.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {order.orderStatus === 'Pending' && orderStatus === 'Confirmed' && (
            <label className="flex items-center gap-2 text-xs text-[#5A424D] bg-[#FFF5F8] rounded-xl border border-[#F5C2D4] p-3 cursor-pointer">
              <input
                type="checkbox"
                checked={deductStock}
                onChange={(e) => setDeductStock(e.target.checked)}
                className="accent-[#D6336C]"
              />
              <span>Automatically deduct ordered quantities from Firestore product inventory</span>
            </label>
          )}

          <div>
            <label className="block text-xs font-semibold text-[#5A424D] mb-1">
              Internal Order Notes
            </label>
            <textarea
              rows={2}
              maxLength={1000}
              value={internalNotes}
              onChange={(e) => setInternalNotes(e.target.value)}
              placeholder="Courier tracking number, verification note..."
              className="w-full p-3 rounded-xl border border-[#EADBCB] text-sm focus:outline-none focus:border-[#D6336C]"
            />
          </div>

          {error && <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700">{error}</div>}

          <div className="flex justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="btn-gold-lux px-4 h-10 rounded-xl text-xs font-semibold"
            >
              Close
            </button>
            <button
              type="submit"
              disabled={saving}
              className="btn-pink-lux px-6 h-10 rounded-xl text-xs font-semibold disabled:opacity-50"
            >
              {saving ? 'Updating...' : 'Save Order Update'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

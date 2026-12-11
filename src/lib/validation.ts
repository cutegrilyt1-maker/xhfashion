import type { Order, SizeChartRow, SizeChartType } from '../types';

export const BLUEPRINT_LIMITS = {
  PRODUCT_NAME_MIN: 2,
  PRODUCT_NAME_MAX: 160,
  PRODUCT_DESC_MAX: 4000,
  CATEGORY_NAME_MAX: 80,
  ORDER_NAME_MIN: 2,
  ORDER_NAME_MAX: 100,
  PHONE_MIN: 7,
  PHONE_MAX: 25,
  ADDRESS_MIN: 5,
  ADDRESS_MAX: 300,
  INSTRUCTIONS_MAX: 300,
  TXN_ID_MAX: 80,
  URL_MAX: 500,
  NOTES_MAX: 1000,
};

export const BLUEPRINT_PATTERNS = {
  SLUG: /^[a-z0-9-]+$/,
  PHONE: /^[0-9+\-\s()]{7,25}$/,
  EMAIL: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
  ORDER_CODE: /^XH-[A-Z0-9-]+$/,
};

export function slugify(text: string): string {
  const cleaned = text
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-');
  return cleaned || 'item';
}

export function formatBDT(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  return `৳${safe.toLocaleString('en-BD')}`;
}

export function getEffectivePrice(price: number, discountPrice: number): number {
  if (discountPrice > 0 && discountPrice < price) {
    return discountPrice;
  }
  return price;
}

export function getDiscountPercent(price: number, discountPrice: number): number {
  if (price <= 0 || discountPrice <= 0 || discountPrice >= price) return 0;
  return Math.round(((price - discountPrice) / price) * 100);
}

export function isValidSafeUrl(url: string): boolean {
  if (!url) return true;
  if (url.startsWith('/src/assets/')) return true;
  if (/^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(url)) return true;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function generateOrderCode(): string {
  const now = new Date();
  const yy = String(now.getFullYear()).slice(-2);
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let rand = '';
  for (let i = 0; i < 4; i++) {
    rand += chars[Math.floor(Math.random() * chars.length)];
  }
  return `XH-${yy}${mm}${dd}-${rand}`;
}

export function normalizeWhatsAppNumber(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (digits.startsWith('880')) return digits;
  if (digits.startsWith('01')) return `88${digits}`;
  return digits || '8801302546021';
}

export function getPaymentMethodLabel(method: Order['paymentMethod']): string {
  switch (method) {
    case 'cod':
      return 'Cash on Delivery (COD)';
    case 'bkash':
      return 'bKash';
    case 'nagad':
      return 'Nagad';
    case 'dbbl':
      return 'Dutch-Bangla Bank';
    default:
      return String(method).toUpperCase();
  }
}

export function buildWhatsAppOrderMessage(order: Omit<Order, 'id'>): string {
  const paymentLabel =
    order.paymentMethod === 'cod'
      ? 'Cash on Delivery (COD)'
      : order.paymentMethod === 'bkash'
        ? 'bKash Manual Payment'
        : order.paymentMethod === 'nagad'
          ? 'Nagad Manual Payment'
          : 'Dutch-Bangla Bank (Bank Transfer)';

  const itemsBlock = order.items
    .map(
      (item, idx) =>
        `${idx + 1}. ${item.name}\nSize: ${item.size}\nColor: ${item.color}\nQuantity: ${item.qty}\nPrice: ৳${item.price * item.qty}`
    )
    .join('\n\n');

  const lines = [
    'XH FASHION — NEW ORDER',
    '',
    `Order ID: ${order.orderCode}`,
    '',
    'Customer Information:',
    `Name: ${order.customerName}`,
    `Phone: ${order.phone}`,
    ...(order.altPhone ? [`Alt Phone: ${order.altPhone}`] : []),
    `District: ${order.district}`,
    `Area: ${order.area}`,
    `Full Address: ${order.fullAddress}`,
    ...(order.deliveryInstructions ? [`Instructions: ${order.deliveryInstructions}`] : []),
    '',
    'Order Details:',
    itemsBlock,
    '',
    `Subtotal: ৳${order.subtotal}`,
    `Delivery Charge: ৳${order.deliveryCharge}`,
    `Grand Total: ৳${order.grandTotal}`,
    '',
    `Payment Method: ${paymentLabel}`,
    `Payment Status: ${order.paymentStatus}`,
    ...(order.transactionId
      ? [
          order.paymentMethod === 'dbbl'
            ? `Transaction Reference Number: ${order.transactionId}`
            : `Transaction ID: ${order.transactionId}`,
        ]
      : []),
    '',
    'Please confirm this order.',
  ];

  return lines.join('\n');
}

export function buildWhatsAppOrderUrl(order: Omit<Order, 'id'>, rawWhatsappNumber: string): string {
  const phone = normalizeWhatsAppNumber(rawWhatsappNumber);
  const message = buildWhatsAppOrderMessage(order);
  return `https://wa.me/${phone}?text=${encodeURIComponent(message)}`;
}

export const SIZE_CHARTS: Record<SizeChartType, SizeChartRow[]> = {
  tops: [
    { size: 'S', chestIn: '38"', lengthIn: '27"', shoulderIn: '17.5"', chestCm: '96.5 cm', lengthCm: '68.5 cm', shoulderCm: '44.5 cm' },
    { size: 'M', chestIn: '40"', lengthIn: '28"', shoulderIn: '18.5"', chestCm: '101.5 cm', lengthCm: '71 cm', shoulderCm: '47 cm' },
    { size: 'L', chestIn: '42"', lengthIn: '29"', shoulderIn: '19.5"', chestCm: '106.5 cm', lengthCm: '73.5 cm', shoulderCm: '49.5 cm' },
    { size: 'XL', chestIn: '44"', lengthIn: '30"', shoulderIn: '20.5"', chestCm: '112 cm', lengthCm: '76 cm', shoulderCm: '52 cm' },
    { size: 'XXL', chestIn: '46"', lengthIn: '31"', shoulderIn: '21.5"', chestCm: '117 cm', lengthCm: '78.5 cm', shoulderCm: '54.5 cm' },
  ],
  panjabi: [
    { size: 'S (38)', chestIn: '40"', lengthIn: '40"', shoulderIn: '17.5"', chestCm: '101.5 cm', lengthCm: '101.5 cm', shoulderCm: '44.5 cm' },
    { size: 'M (40)', chestIn: '42"', lengthIn: '41.5"', shoulderIn: '18.5"', chestCm: '106.5 cm', lengthCm: '105.5 cm', shoulderCm: '47 cm' },
    { size: 'L (42)', chestIn: '44"', lengthIn: '43"', shoulderIn: '19.5"', chestCm: '112 cm', lengthCm: '109 cm', shoulderCm: '49.5 cm' },
    { size: 'XL (44)', chestIn: '46"', lengthIn: '44"', shoulderIn: '20.5"', chestCm: '117 cm', lengthCm: '112 cm', shoulderCm: '52 cm' },
    { size: 'XXL (46)', chestIn: '48"', lengthIn: '45"', shoulderIn: '21.5"', chestCm: '122 cm', lengthCm: '114.5 cm', shoulderCm: '54.5 cm' },
  ],
  bottoms: [
    { size: '28', waistIn: '28"', lengthIn: '39"', waistCm: '71 cm', lengthCm: '99 cm' },
    { size: '30', waistIn: '30"', lengthIn: '39.5"', waistCm: '76 cm', lengthCm: '100.5 cm' },
    { size: '32', waistIn: '32"', lengthIn: '40"', waistCm: '81 cm', lengthCm: '101.5 cm' },
    { size: '34', waistIn: '34"', lengthIn: '40.5"', waistCm: '86.5 cm', lengthCm: '103 cm' },
    { size: '36', waistIn: '36"', lengthIn: '41"', waistCm: '91.5 cm', lengthCm: '104 cm' },
  ],
  accessories: [
    { size: 'Free Size', chestIn: 'Standard Fit', lengthIn: 'Adjustable', chestCm: 'Standard Fit', lengthCm: 'Adjustable' },
  ],
};

export const BANGLADESH_DISTRICTS: string[] = [
  'Dhaka', 'Chattogram', 'Gazipur', 'Narayanganj', 'Sylhet', 'Rajshahi', 'Khulna',
  'Barishal', 'Rangpur', 'Mymensingh', 'Cumilla', 'Bogura', 'Cox’s Bazar', 'Jashore',
  'Brahmanbaria', 'Tangail', 'Narsingdi', 'Feni', 'Noakhali', 'Dinajpur', 'Pabna',
  'Sirajganj', 'Kushtia', 'Faridpur', 'Satkhira', 'Bagerhat', 'Kishoreganj', 'Munshiganj',
  'Manikganj', 'Jamalpur', 'Sherpur', 'Netrokona', 'Habiganj', 'Moulvibazar', 'Sunamganj',
  'Chandpur', 'Lakshmipur', 'Rangamati', 'Bandarban', 'Khagrachari', 'Natore', 'Naogaon',
  'Chapainawabganj', 'Joypurhat', 'Gaibandha', 'Kurigram', 'Lalmonirhat', 'Nilphamari',
  'Panchagarh', 'Thakurgaon', 'Bhola', 'Jhalokati', 'Patuakhali', 'Pirojpur', 'Barguna',
  'Chuadanga', 'Jhenaidah', 'Magura', 'Meherpur', 'Narail', 'Gopalganj', 'Madaripur',
  'Rajbari', 'Shariatpur',
];

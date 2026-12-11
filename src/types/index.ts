export type SizeChartType = 'tops' | 'bottoms' | 'panjabi' | 'accessories';
export type ProductStatus = 'active' | 'draft' | 'out_of_stock';
export type DeliveryZone = 'inside_dhaka' | 'outside_dhaka';
export type PaymentMethod = 'cod' | 'bkash' | 'nagad' | 'dbbl';
export type PaymentStatus = 'Unpaid (COD)' | 'Pending Verification' | 'Verified' | 'Rejected' | 'Failed';
export type OrderStatus = 'Pending' | 'Confirmed' | 'Processing' | 'Shipped' | 'Delivered' | 'Cancelled';
export type BannerPlacement = 'hero' | 'promo_1' | 'promo_2';
export type CustomerTag = 'Standard' | 'VIP' | 'Repeat' | 'Flagged';

export interface Product {
  id: string;
  name: string;
  slug: string;
  description: string;
  category: string;
  price: number;
  discountPrice: number;
  sizes: string[];
  sizeStock: Record<string, number>;
  colors: string[];
  images: string[];
  stock: number;
  sku: string;
  fabric: string;
  gsm: string;
  sizeChartType: SizeChartType;
  status: ProductStatus;
  isActive: boolean;
  isFeatured: boolean;
  isNewArrival: boolean;
  isBestSeller: boolean;
  isTrending: boolean;
  isSpecialOffer: boolean;
  isSeasonal: boolean;
  saleBadge: string;
  sortOrder: number;
  popularity: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Category {
  id: string;
  name: string;
  slug: string;
  description: string;
  image: string;
  sortOrder: number;
  isActive: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface OrderItemSnapshot {
  productId: string;
  sku: string;
  name: string;
  image: string;
  size: string;
  color: string;
  qty: number;
  price: number;
}

export interface Order {
  id: string;
  orderCode: string;
  customerName: string;
  phone: string;
  altPhone: string;
  district: string;
  area: string;
  fullAddress: string;
  deliveryInstructions: string;
  deliveryZone: DeliveryZone;
  items: OrderItemSnapshot[];
  subtotal: number;
  deliveryCharge: number;
  grandTotal: number;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  transactionId: string;
  paymentScreenshotUrl: string;
  orderStatus: OrderStatus;
  internalNotes: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Banner {
  id: string;
  title: string;
  subtitle: string;
  ctaLabel: string;
  ctaLink: string;
  image: string;
  placement: BannerPlacement;
  isActive: boolean;
  sortOrder: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface StorePublicSettings {
  storeName: string;
  logoText: string;
  logoUrl: string;
  announcementText: string;
  heroHeadline: string;
  heroSubtitle: string;
  heroCtaText: string;
  heroImage: string;
  whatsappNumber: string;
  contactPhone: string;
  contactEmail: string;
  storeAddress: string;
  instagramUrl: string;
  facebookUrl: string;
  tiktokUrl: string;
  footerTagline: string;
  insideDhakaCharge: number;
  outsideDhakaCharge: number;
  codEnabled: boolean;
  bkashEnabled: boolean;
  bkashNumber: string;
  bkashInstructions: string;
  nagadEnabled: boolean;
  nagadNumber: string;
  nagadInstructions: string;
  dbblEnabled: boolean;
  dbblBankName: string;
  dbblAccountType: string;
  dbblAccountNumber: string;
  dbblInstructions: string;
  featuredCollectionTitle: string;
  deliveryInfo: string;
  returnPolicy: string;
  privacyPolicy: string;
  termsAndConditions: string;
  updatedAt?: unknown;
}

export interface CustomerRecord {
  id: string;
  name: string;
  phone: string;
  district: string;
  area: string;
  notes: string;
  tag: CustomerTag;
  updatedAt?: unknown;
}

export interface CartItem {
  key: string;
  productId: string;
  sku: string;
  name: string;
  image: string;
  size: string;
  color: string;
  qty: number;
  price: number;
  regularPrice: number;
  maxStock: number;
}

export interface SizeChartRow {
  size: string;
  chestIn?: string;
  lengthIn?: string;
  shoulderIn?: string;
  waistIn?: string;
  chestCm?: string;
  lengthCm?: string;
  shoulderCm?: string;
  waistCm?: string;
}

export const DEFAULT_WHATSAPP_NUMBER = '8801302546021';

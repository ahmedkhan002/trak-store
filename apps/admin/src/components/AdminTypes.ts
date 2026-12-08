import type {
  AdminRole,
  CityCourierRate,
  FulfillmentStatus,
  PaymentMethod,
  PaymentStatus,
  StoreCategory,
} from '@trak/shared';

export interface AdminSession {
  id: string;
  name: string;
  email: string;
  role: AdminRole;
}

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface DashboardPayload {
  range?: { from: string; to: string };
  metrics: {
    revenuePaisa: number;
    totalOrders: number;
    aovPaisa: number;
    totalProducts: number;
    totalCustomers: number;
    newCustomers?: number;
    lowStockCount: number;
  };
  salesTrend: Array<{ date: string; revenuePaisa: number; orders: number }>;
  statusBreakdown?: Array<{ status: FulfillmentStatus; count: number }>;
  bestSellers: Array<{ title: string; units: number; revenuePaisa: number }>;
  lowStockAlerts: Array<{
    id: string;
    productId?: string;
    sku: string;
    colorName: string;
    sizeEu: number;
    stock: number;
    lowStockThreshold: number;
    productTitle: string;
  }>;
  recentOrders: Array<{
    id: string;
    orderNumber: string;
    customerName: string;
    city: string;
    totalPaisa: number;
    paymentStatus: PaymentStatus;
    fulfillmentStatus: FulfillmentStatus;
    createdAt: string;
  }>;
}

export interface AdminVariant {
  id: string;
  productId?: string;
  sku: string;
  colorName: string;
  colorHex: string;
  sizeEu: number;
  stock: number;
  lowStockThreshold: number;
  priceOverridePaisa?: number | null;
  productTitle?: string;
  productSlug?: string;
  productStatus?: string;
}

export interface AdminProduct {
  id: string;
  title: string;
  slug: string;
  subtitle: string;
  description: string;
  category: StoreCategory;
  collectionSlug: string;
  tags: string[];
  pricePaisa: number;
  compareAtPricePaisa: number | null;
  saleStartsAt?: string | null;
  saleEndsAt?: string | null;
  images: string[];
  imageAlts?: string[];
  status: 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';
  isNewArrival: boolean;
  isFeatured: boolean;
  dropEndsAt?: string | null;
  totalStock: number;
  hasLowStock?: boolean;
  variants: AdminVariant[];
  story: {
    kicker: string;
    origin: string;
    inspiration: string;
    materials: string[];
    construction: string;
    designDetails: string[];
  };
  seo: {
    metaTitle: string;
    metaDescription: string;
    ogImage: string;
  };
  createdAt?: string;
  updatedAt?: string;
}

export interface AdminOrderItem {
  productId: string;
  productSlug: string;
  title: string;
  variantSku: string;
  colorName: string;
  sizeEu: number;
  image: string;
  unitPricePaisa: number;
  quantity: number;
  lineTotalPaisa: number;
}

export interface AdminOrder {
  id: string;
  orderNumber: string;
  guestEmail: string;
  shippingAddress: {
    fullName: string;
    phone: string;
    province: string;
    city: string;
    area: string;
    landmark?: string;
    postalCode?: string;
  };
  items: AdminOrderItem[];
  subtotalPaisa: number;
  discountPaisa: number;
  shippingPaisa: number;
  totalPaisa: number;
  couponCode?: string | null;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  fulfillmentStatus: FulfillmentStatus;
  trackingNumber: string;
  refundedPaisa?: number;
  refundReason?: string;
  notes?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface AdminShipment {
  id?: string;
  orderNumber: string;
  trackingNumber: string;
  courierName: string;
  city: string;
  etaDays: string;
  ratePaisa: number;
  timeline: Array<{
    status: string;
    location: string;
    message: string;
    timestamp: string;
  }>;
}

export interface AdminPayment {
  id?: string;
  method: PaymentMethod;
  status: PaymentStatus;
  amountPaisa: number;
  transactionRef: string;
  bankTransferRef?: string;
  bankProofUrl?: string;
}

export interface AdminCustomer {
  id: string;
  name: string;
  email: string;
  phone: string;
  savedAddresses?: Array<{
    id?: string;
    label: string;
    fullName: string;
    phone: string;
    province: string;
    city: string;
    area: string;
    landmark?: string;
    postalCode?: string;
    isDefault: boolean;
  }>;
  notes: string[];
  orderCount: number;
  totalSpentPaisa: number;
  createdAt: string;
}

export interface AdminDiscount {
  id: string;
  code: string;
  description: string;
  type: 'PERCENTAGE' | 'FIXED' | 'FREE_SHIPPING';
  value: number;
  minOrderPaisa: number;
  maxDiscountPaisa?: number | null;
  usageLimit?: number | null;
  usedCount: number;
  expiresAt: string;
  active: boolean;
}

export interface AdminCollection {
  id: string;
  slug: string;
  title: string;
  subtitle: string;
  story: string;
  heroImage: string;
  isDrop: boolean;
  dropStartsAt?: string | null;
  dropEndsAt?: string | null;
  sortOrder: number;
  productCount?: number;
}

export interface AdminJournalArticle {
  slug: string;
  title: string;
  excerpt: string;
  body: string[];
  coverImage: string;
  author: string;
  publishedAt: string;
  readMinutes: number;
  tags: string[];
  seo?: {
    metaTitle?: string;
    metaDescription?: string;
    ogImage?: string;
  };
}

export interface AdminCms {
  announcementText: string;
  announcementLink: string;
  announcementStatus?: 'DRAFT' | 'PUBLISHED';
  heroEyebrow: string;
  heroHeadline: string;
  heroSubheadline: string;
  heroCtaLabel: string;
  heroCtaHref: string;
  banners?: Array<{
    id: string;
    title: string;
    subtitle: string;
    image: string;
    href: string;
    placement: 'HOME_TOP' | 'SHOP_HEADER' | 'DROPS_HERO';
    status: 'DRAFT' | 'PUBLISHED';
  }>;
  homepageSections?: Array<{
    id: string;
    key: string;
    title: string;
    visible: boolean;
    status: 'DRAFT' | 'PUBLISHED';
  }>;
  faqs: Array<{ question: string; answer: string; category: string }>;
  journalArticles?: AdminJournalArticle[];
}

export interface AdminSettings {
  storeName: string;
  supportEmail: string;
  supportPhone: string;
  demoBannerText: string;
  freeShippingThresholdPaisa: number;
  defaultLowStockThreshold: number;
  cityRates: CityCourierRate[];
}

export interface AdminStaffMember {
  id: string;
  name: string;
  email: string;
  role: AdminRole;
  isActive: boolean;
  phone?: string;
  createdAt: string;
}

export interface AdminAuditLog {
  id: string;
  actorId: string;
  actorEmail: string;
  actorRole: string;
  action: string;
  resourceType: string;
  resourceId: string;
  before?: Record<string, unknown> | null;
  after?: Record<string, unknown> | null;
  details?: Record<string, unknown>;
  createdAt: string;
}

export interface StockMovementRow {
  id: string;
  sku: string;
  delta: number;
  previousStock: number;
  newStock: number;
  reason: string;
  note: string;
  actorEmail: string;
  createdAt: string;
}

import { z } from 'zod';
import {
  ADMIN_ROLES,
  FULFILLMENT_STATUSES,
  PAKISTAN_PROVINCES,
  PAYMENT_METHODS,
  PAYMENT_STATUSES,
  STORE_CATEGORIES,
} from './constants.js';

export const pakistanPhoneRegex = /^(\+92|0)3[0-9]{9}$/;

export const pakistanPhoneSchema = z
  .string()
  .trim()
  .transform((val) => val.replace(/[\s-]/g, ''))
  .refine((val) => pakistanPhoneRegex.test(val), {
    message: 'Enter a valid Pakistan mobile number (+923XXXXXXXXX or 03XXXXXXXXX)',
  });

export const addressSchema = z.object({
  fullName: z.string().trim().min(2, 'Full name is required').max(100),
  phone: pakistanPhoneSchema,
  province: z.enum(PAKISTAN_PROVINCES),
  city: z.string().trim().min(2, 'City is required').max(80),
  area: z.string().trim().min(2, 'Area / Sector / Block is required').max(120),
  landmark: z.string().trim().max(160).optional().default(''),
  postalCode: z.string().trim().regex(/^[0-9]{5}$/, 'Enter 5-digit postal code').optional().or(z.literal('')),
});

export const registerSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(80),
  email: z.string().trim().toLowerCase().email('Valid email is required'),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .max(128)
    .regex(/[A-Z]/, 'Include at least one uppercase letter')
    .regex(/[0-9]/, 'Include at least one number'),
  phone: pakistanPhoneSchema.optional(),
});

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email('Valid email is required'),
  password: z.string().min(1, 'Password is required').max(128),
});

export const variantInputSchema = z.object({
  sku: z.string().trim().min(3).max(64),
  colorName: z.string().trim().min(1).max(40),
  colorHex: z.string().trim().regex(/^#[0-9A-Fa-f]{6}$/, 'Invalid hex color'),
  sizeEu: z.number().int().min(35).max(48),
  stock: z.number().int().min(0).max(100_000),
  lowStockThreshold: z.number().int().min(0).max(500).default(4),
  priceOverridePaisa: z.number().int().positive().max(100_000_000).nullable().optional(),
});

export const productStorySchema = z.object({
  kicker: z.string().trim().min(2).max(80),
  origin: z.string().trim().min(10).max(1200),
  inspiration: z.string().trim().min(10).max(1200),
  materials: z.array(z.string().trim().min(2).max(160)).min(1).max(12),
  construction: z.string().trim().min(10).max(1200),
  designDetails: z.array(z.string().trim().min(2).max(160)).min(1).max(10),
});

export const productCreateSchema = z.object({
  title: z.string().trim().min(3).max(120),
  slug: z
    .string()
    .trim()
    .min(3)
    .max(140)
    .regex(/^[a-z0-9-]+$/, 'Slug must contain lowercase letters, numbers, and hyphens only'),
  subtitle: z.string().trim().min(3).max(180),
  description: z.string().trim().min(10).max(2000),
  category: z.enum(STORE_CATEGORIES),
  collectionSlug: z.string().trim().min(2).max(80),
  tags: z.array(z.string().trim().min(1).max(40)).max(12).default([]),
  pricePaisa: z.number().int().positive().max(100_000_000),
  compareAtPricePaisa: z.number().int().positive().max(100_000_000).nullable().optional(),
  saleStartsAt: z.string().datetime().nullable().optional(),
  saleEndsAt: z.string().datetime().nullable().optional(),
  images: z.array(z.string().trim().min(1)).min(1).max(8),
  imageAlts: z.array(z.string().trim().max(180)).optional().default([]),
  status: z.enum(['DRAFT', 'PUBLISHED', 'ARCHIVED']).default('PUBLISHED'),
  isNewArrival: z.boolean().default(false),
  isFeatured: z.boolean().default(false),
  dropEndsAt: z.string().datetime().nullable().optional(),
  story: productStorySchema,
  seo: z
    .object({
      metaTitle: z.string().trim().max(70).optional().default(''),
      metaDescription: z.string().trim().max(170).optional().default(''),
      ogImage: z.string().trim().optional().default(''),
    })
    .optional()
    .default({ metaTitle: '', metaDescription: '', ogImage: '' }),
  variants: z.array(variantInputSchema).min(1),
});

export const productUpdateSchema = productCreateSchema.partial();

export const productBulkActionSchema = z.object({
  ids: z.array(z.string().trim().min(1)).min(1).max(100),
  action: z.enum(['PUBLISH', 'UNPUBLISH', 'ARCHIVE', 'ASSIGN_COLLECTION']),
  collectionSlug: z.string().trim().min(2).max(80).optional(),
});

export const productCsvImportSchema = z.object({
  csv: z.string().trim().min(1, 'CSV payload is required'),
  dryRun: z.boolean().optional().default(false),
});

export const productQuerySchema = z.object({
  q: z.string().trim().max(100).optional(),
  category: z.string().trim().max(60).optional(),
  collection: z.string().trim().max(60).optional(),
  color: z.string().trim().max(40).optional(),
  size: z.coerce.number().int().min(35).max(48).optional(),
  minPricePaisa: z.coerce.number().int().min(0).optional(),
  maxPricePaisa: z.coerce.number().int().min(0).optional(),
  inStockOnly: z
    .union([z.boolean(), z.enum(['true', 'false'])])
    .transform((v) => v === true || v === 'true')
    .optional(),
  sort: z
    .enum(['featured', 'newest', 'price-asc', 'price-desc', 'rating'])
    .optional()
    .default('featured'),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(12),
});

export const cartItemSchema = z.object({
  productId: z.string().trim().min(1),
  variantSku: z.string().trim().min(1),
  quantity: z.number().int().min(1).max(10),
});

export const mergeCartSchema = z.object({
  items: z.array(cartItemSchema).max(30),
});

export const applyCouponSchema = z.object({
  code: z.string().trim().min(2).max(40).toUpperCase(),
  subtotalPaisa: z.number().int().nonnegative().optional(),
  city: z.string().trim().optional(),
});

export const checkoutSchema = z.object({
  email: z.string().trim().toLowerCase().email('Valid email is required for order updates'),
  shippingAddress: addressSchema,
  paymentMethod: z.enum(PAYMENT_METHODS),
  couponCode: z.string().trim().max(40).toUpperCase().optional().or(z.literal('')),
  idempotencyKey: z.string().trim().min(8).max(120),
  items: z.array(cartItemSchema).min(1, 'Cart cannot be empty').max(30),
  bankTransferRef: z.string().trim().max(120).optional(),
  bankProofUrl: z.string().trim().max(300).optional(),
  cardTestOutcome: z.enum(['SUCCEED', 'FAIL', 'PENDING']).optional().default('SUCCEED'),
  notes: z.string().trim().max(400).optional(),
});

export const paymentWebhookSchema = z.object({
  eventId: z.string().trim().min(4).max(120),
  orderNumber: z.string().trim().min(4).max(40),
  paymentStatus: z.enum(PAYMENT_STATUSES),
  transactionRef: z.string().trim().min(4).max(120),
  timestamp: z.number().int(),
  signature: z.string().trim().min(16).max(256),
});

export const orderStatusUpdateSchema = z.object({
  fulfillmentStatus: z.enum(FULFILLMENT_STATUSES).optional(),
  paymentStatus: z.enum(PAYMENT_STATUSES).optional(),
  trackingNumber: z.string().trim().max(80).optional(),
  note: z.string().trim().max(300).optional(),
});

export const orderRefundSchema = z.object({
  amountPaisa: z.number().int().positive().max(100_000_000).optional(),
  reason: z.string().trim().min(3, 'Refund reason is required').max(300),
});

export const stockAdjustmentSchema = z.object({
  variantId: z.string().trim().min(1),
  delta: z.number().int().min(-10_000).max(10_000).refine((v) => v !== 0, 'Delta cannot be 0'),
  reason: z.enum(['RESTOCK', 'CORRECTION', 'DAMAGED', 'RETURN', 'RESERVE']),
  note: z.string().trim().max(240).optional().default(''),
});

export const inventoryThresholdSchema = z.object({
  lowStockThreshold: z.number().int().min(0).max(500),
});

export const discountCreateSchema = z.object({
  code: z.string().trim().min(2).max(40).toUpperCase(),
  description: z.string().trim().min(3).max(200),
  type: z.enum(['PERCENTAGE', 'FIXED', 'FREE_SHIPPING']),
  value: z.number().int().min(0).max(10_000_000),
  minOrderPaisa: z.number().int().min(0).default(0),
  maxDiscountPaisa: z.number().int().min(0).nullable().optional(),
  usageLimit: z.number().int().min(1).nullable().optional(),
  expiresAt: z.string().datetime(),
  active: z.boolean().default(true),
});

export const reviewCreateSchema = z.object({
  rating: z.number().int().min(1).max(5),
  title: z.string().trim().min(2).max(100),
  comment: z.string().trim().min(6).max(800),
});

export const newsletterSchema = z.object({
  email: z.string().trim().toLowerCase().email('Enter a valid email address'),
  source: z.string().trim().max(60).optional().default('footer'),
});

export const notifyDropSchema = z.object({
  email: z.string().trim().toLowerCase().email('Enter a valid email address'),
  productSlug: z.string().trim().min(2).max(120),
});

export const contactSchema = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().toLowerCase().email(),
  orderNumber: z.string().trim().max(40).optional().default(''),
  message: z.string().trim().min(10).max(2000),
});

export const cmsBannerSchema = z.object({
  id: z.string().trim().min(1),
  title: z.string().trim().min(2).max(120),
  subtitle: z.string().trim().max(240).optional().default(''),
  image: z.string().trim().min(1),
  href: z.string().trim().min(1).max(180),
  placement: z.enum(['HOME_TOP', 'SHOP_HEADER', 'DROPS_HERO']).default('HOME_TOP'),
  status: z.enum(['DRAFT', 'PUBLISHED']).default('PUBLISHED'),
});

export const cmsHomepageSectionSchema = z.object({
  id: z.string().trim().min(1),
  key: z.string().trim().min(2).max(60),
  title: z.string().trim().min(2).max(120),
  visible: z.boolean().default(true),
  status: z.enum(['DRAFT', 'PUBLISHED']).default('PUBLISHED'),
});

export const cmsUpdateSchema = z.object({
  announcementText: z.string().trim().min(4).max(180),
  announcementLink: z.string().trim().min(1).max(180),
  announcementStatus: z.enum(['DRAFT', 'PUBLISHED']).optional().default('PUBLISHED'),
  heroEyebrow: z.string().trim().min(2).max(80),
  heroHeadline: z.string().trim().min(4).max(140),
  heroSubheadline: z.string().trim().min(8).max(320),
  heroCtaLabel: z.string().trim().min(2).max(40),
  heroCtaHref: z.string().trim().min(1).max(120),
  banners: z.array(cmsBannerSchema).max(12).optional().default([]),
  homepageSections: z.array(cmsHomepageSectionSchema).max(16).optional().default([]),
  faqs: z
    .array(
      z.object({
        question: z.string().trim().min(4).max(220),
        answer: z.string().trim().min(8).max(1000),
        category: z.string().trim().min(2).max(40),
      })
    )
    .max(30),
});

export const collectionUpsertSchema = z.object({
  slug: z
    .string()
    .trim()
    .min(2)
    .max(80)
    .regex(/^[a-z0-9-]+$/, 'Slug must contain lowercase letters, numbers, and hyphens only'),
  title: z.string().trim().min(2).max(120),
  subtitle: z.string().trim().min(2).max(240),
  story: z.string().trim().min(10).max(3000),
  heroImage: z.string().trim().min(1),
  isDrop: z.boolean().default(false),
  dropStartsAt: z.string().datetime().nullable().optional(),
  dropEndsAt: z.string().datetime().nullable().optional(),
  sortOrder: z.number().int().min(0).max(1000).default(0),
});

export const journalArticleUpsertSchema = z.object({
  slug: z
    .string()
    .trim()
    .min(2)
    .max(120)
    .regex(/^[a-z0-9-]+$/, 'Slug must contain lowercase letters, numbers, and hyphens only'),
  title: z.string().trim().min(4).max(160),
  excerpt: z.string().trim().min(10).max(400),
  body: z.array(z.string().trim().min(4)).min(1, 'Provide at least one paragraph'),
  coverImage: z.string().trim().min(1),
  author: z.string().trim().min(2).max(100),
  publishedAt: z.string().trim().min(4).max(40),
  readMinutes: z.number().int().min(1).max(60),
  tags: z.array(z.string().trim().min(1).max(40)).max(12).default([]),
  seo: z
    .object({
      metaTitle: z.string().trim().max(70).optional().default(''),
      metaDescription: z.string().trim().max(170).optional().default(''),
      ogImage: z.string().trim().optional().default(''),
    })
    .optional()
    .default({ metaTitle: '', metaDescription: '', ogImage: '' }),
});

export const storeSettingsSchema = z.object({
  storeName: z.string().trim().min(2).max(80),
  supportEmail: z.string().trim().email(),
  supportPhone: z.string().trim().min(5).max(30),
  demoBannerText: z.string().trim().min(4).max(180),
  freeShippingThresholdPaisa: z.number().int().min(0).max(100_000_000),
  defaultLowStockThreshold: z.number().int().min(0).max(500),
  cityRates: z
    .array(
      z.object({
        city: z.string().trim().min(2).max(60),
        province: z.enum(PAKISTAN_PROVINCES),
        ratePaisa: z.number().int().min(0).max(10_000_000),
        etaDays: z.string().trim().min(2).max(60),
        courierName: z.string().trim().min(2).max(80),
      })
    )
    .min(1),
});

export const staffUpdateSchema = z.object({
  role: z.enum(ADMIN_ROLES).optional(),
  isActive: z.boolean().optional(),
});

// -----------------------------------------------------------------------------
// Canonical Entity Zod Schemas & Inferred Types (Storefront, Admin, API Shared)
// -----------------------------------------------------------------------------

export const userEntitySchema = z.object({
  id: z.string().min(1),
  name: z.string().min(2),
  email: z.string().email(),
  role: z.enum(['CUSTOMER', ...ADMIN_ROLES]),
  isActive: z.boolean().default(true),
  phone: z.string().optional().default(''),
  savedAddresses: z.array(
    addressSchema.extend({
      id: z.string().optional(),
      label: z.string().default('Primary'),
      isDefault: z.boolean().default(false),
    })
  ),
  notes: z.array(z.string()).default([]),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

export const variantEntitySchema = variantInputSchema.extend({
  id: z.string().min(1),
  productId: z.string().min(1),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

export const collectionEntitySchema = z.object({
  id: z.string().min(1),
  slug: z.string().min(2),
  title: z.string().min(2),
  subtitle: z.string().min(2),
  story: z.string().min(10),
  heroImage: z.string().min(1),
  isDrop: z.boolean(),
  dropStartsAt: z.string().datetime().nullable().optional(),
  dropEndsAt: z.string().datetime().nullable().optional(),
  sortOrder: z.number().int(),
});

export const productEntitySchema = productCreateSchema.omit({ variants: true }).extend({
  id: z.string().min(1),
  ratingAverage: z.number().min(0).max(5),
  reviewCount: z.number().int().min(0),
  variants: z.array(variantEntitySchema).optional(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

export const orderItemEntitySchema = z.object({
  productId: z.string().min(1),
  productSlug: z.string().min(1),
  title: z.string().min(1),
  variantSku: z.string().min(1),
  colorName: z.string().min(1),
  sizeEu: z.number().int().min(35).max(48),
  image: z.string().min(1),
  unitPricePaisa: z.number().int().nonnegative(),
  quantity: z.number().int().positive(),
  lineTotalPaisa: z.number().int().nonnegative(),
});

export const orderEntitySchema = z.object({
  id: z.string().min(1),
  orderNumber: z.string().min(4),
  userId: z.string().nullable().optional(),
  guestEmail: z.string().email(),
  shippingAddress: addressSchema,
  items: z.array(orderItemEntitySchema).min(1),
  subtotalPaisa: z.number().int().nonnegative(),
  discountPaisa: z.number().int().nonnegative(),
  shippingPaisa: z.number().int().nonnegative(),
  totalPaisa: z.number().int().nonnegative(),
  couponCode: z.string().nullable().optional(),
  paymentMethod: z.enum(PAYMENT_METHODS),
  paymentStatus: z.enum(PAYMENT_STATUSES),
  fulfillmentStatus: z.enum(FULFILLMENT_STATUSES),
  idempotencyKey: z.string().min(4),
  trackingNumber: z.string().min(4),
  refundedPaisa: z.number().int().nonnegative().optional().default(0),
  refundReason: z.string().optional().default(''),
  notes: z.string().optional().default(''),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

export const paymentEntitySchema = z.object({
  id: z.string().min(1),
  orderId: z.string().min(1),
  orderNumber: z.string().min(4),
  method: z.enum(PAYMENT_METHODS),
  status: z.enum(PAYMENT_STATUSES),
  amountPaisa: z.number().int().nonnegative(),
  idempotencyKey: z.string().min(4),
  transactionRef: z.string().min(1),
  bankTransferRef: z.string().optional().default(''),
  proofUrl: z.string().optional().default(''),
  webhookEvents: z.array(z.string()).default([]),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

export const cartEntitySchema = z.object({
  id: z.string().min(1),
  userId: z.string().nullable().optional(),
  guestSessionId: z.string().nullable().optional(),
  items: z.array(cartItemSchema),
  updatedAt: z.string().datetime(),
});

export const discountEntitySchema = discountCreateSchema.extend({
  id: z.string().min(1),
  usedCount: z.number().int().min(0),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

export const reviewEntitySchema = reviewCreateSchema.extend({
  id: z.string().min(1),
  productId: z.string().min(1),
  userId: z.string().nullable().optional(),
  authorName: z.string().min(1),
  verifiedPurchase: z.boolean(),
  createdAt: z.string().datetime(),
});

export const wishlistEntitySchema = z.object({
  id: z.string().min(1),
  userId: z.string().min(1),
  productIds: z.array(z.string().min(1)),
  updatedAt: z.string().datetime(),
});

export const shipmentEntitySchema = z.object({
  id: z.string().min(1),
  orderId: z.string().min(1),
  orderNumber: z.string().min(4),
  trackingNumber: z.string().min(4),
  courierName: z.string().min(2),
  city: z.string().min(2),
  etaDays: z.string().min(2),
  ratePaisa: z.number().int().nonnegative(),
  timeline: z.array(
    z.object({
      status: z.string().min(2),
      location: z.string().min(2),
      timestamp: z.string().datetime(),
      note: z.string().min(2),
    })
  ),
});

export const contentBlockEntitySchema = cmsUpdateSchema.extend({
  key: z.literal('global'),
  journalArticles: z.array(journalArticleUpsertSchema).default([]),
});

export const auditLogEntitySchema = z.object({
  id: z.string().min(1),
  actorId: z.string().min(1),
  actorEmail: z.string().email(),
  actorRole: z.string().min(2),
  action: z.string().min(2),
  resourceType: z.string().min(2),
  resourceId: z.string().min(1),
  before: z.record(z.unknown()).nullable().optional(),
  after: z.record(z.unknown()).nullable().optional(),
  details: z.record(z.unknown()).default({}),
  createdAt: z.string().datetime(),
});

export const stockMovementEntitySchema = z.object({
  id: z.string().min(1),
  productId: z.string().min(1),
  variantId: z.string().min(1),
  sku: z.string().min(3),
  delta: z.number().int(),
  previousStock: z.number().int().min(0),
  newStock: z.number().int().min(0),
  reason: z.enum(['ORDER_RESERVE', 'ORDER_CANCEL', 'RESTOCK', 'CORRECTION', 'DAMAGED', 'RETURN', 'RESERVE']),
  actorId: z.string().optional(),
  note: z.string().optional().default(''),
  createdAt: z.string().datetime(),
});

export type AddressInput = z.infer<typeof addressSchema>;
export type ProductCreateInput = z.infer<typeof productCreateSchema>;
export type ProductUpdateInput = z.infer<typeof productUpdateSchema>;
export type ProductBulkActionInput = z.infer<typeof productBulkActionSchema>;
export type ProductCsvImportInput = z.infer<typeof productCsvImportSchema>;
export type ProductQueryInput = z.infer<typeof productQuerySchema>;
export type CheckoutInput = z.infer<typeof checkoutSchema>;
export type CollectionUpsertInput = z.infer<typeof collectionUpsertSchema>;
export type JournalArticleUpsertInput = z.infer<typeof journalArticleUpsertSchema>;
export type StoreSettingsInput = z.infer<typeof storeSettingsSchema>;
export type StaffUpdateInput = z.infer<typeof staffUpdateSchema>;
export type OrderRefundInput = z.infer<typeof orderRefundSchema>;
export type AdminUserRole = (typeof ADMIN_ROLES)[number];

export type UserEntity = z.infer<typeof userEntitySchema>;
export type ProductEntity = z.infer<typeof productEntitySchema>;
export type VariantEntity = z.infer<typeof variantEntitySchema>;
export type CollectionEntity = z.infer<typeof collectionEntitySchema>;
export type OrderItemEntity = z.infer<typeof orderItemEntitySchema>;
export type OrderEntity = z.infer<typeof orderEntitySchema>;
export type PaymentEntity = z.infer<typeof paymentEntitySchema>;
export type CartEntity = z.infer<typeof cartEntitySchema>;
export type DiscountEntity = z.infer<typeof discountEntitySchema>;
export type ReviewEntity = z.infer<typeof reviewEntitySchema>;
export type WishlistEntity = z.infer<typeof wishlistEntitySchema>;
export type ShipmentEntity = z.infer<typeof shipmentEntitySchema>;
export type ContentBlockEntity = z.infer<typeof contentBlockEntitySchema>;
export type AuditLogEntity = z.infer<typeof auditLogEntitySchema>;
export type StockMovementEntity = z.infer<typeof stockMovementEntitySchema>;

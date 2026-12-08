export const CURRENCY_CODE = 'PKR' as const;
export const PAISA_PER_PKR = 100;
export const FREE_SHIPPING_THRESHOLD_PAISA = 1_500_000; // PKR 15,000

export const PAKISTAN_PROVINCES = [
  'Sindh',
  'Punjab',
  'Islamabad Capital Territory',
  'Khyber Pakhtunkhwa',
  'Balochistan',
  'Gilgit-Baltistan',
  'Azad Kashmir',
] as const;

export type PakistanProvince = (typeof PAKISTAN_PROVINCES)[number];

export interface CityCourierRate {
  city: string;
  province: PakistanProvince;
  ratePaisa: number;
  etaDays: string;
  courierName: string;
}

export const PAKISTAN_CITY_RATES: readonly CityCourierRate[] = [
  { city: 'Karachi', province: 'Sindh', ratePaisa: 25_000, etaDays: '1–2 business days', courierName: 'TRAK Express Courier' },
  { city: 'Hyderabad', province: 'Sindh', ratePaisa: 35_000, etaDays: '2–3 business days', courierName: 'TRAK Express Courier' },
  { city: 'Lahore', province: 'Punjab', ratePaisa: 35_000, etaDays: '2–3 business days', courierName: 'TCS Overland Mock' },
  { city: 'Islamabad', province: 'Islamabad Capital Territory', ratePaisa: 35_000, etaDays: '2–3 business days', courierName: 'TCS Overland Mock' },
  { city: 'Rawalpindi', province: 'Punjab', ratePaisa: 35_000, etaDays: '2–3 business days', courierName: 'TCS Overland Mock' },
  { city: 'Faisalabad', province: 'Punjab', ratePaisa: 40_000, etaDays: '3–4 business days', courierName: 'Leopards Dispatch Mock' },
  { city: 'Multan', province: 'Punjab', ratePaisa: 40_000, etaDays: '3–4 business days', courierName: 'Leopards Dispatch Mock' },
  { city: 'Peshawar', province: 'Khyber Pakhtunkhwa', ratePaisa: 45_000, etaDays: '3–5 business days', courierName: 'Leopards Dispatch Mock' },
  { city: 'Quetta', province: 'Balochistan', ratePaisa: 55_000, etaDays: '4–6 business days', courierName: 'TRAK Air Cargo Mock' },
  { city: 'Other City', province: 'Punjab', ratePaisa: 50_000, etaDays: '4–6 business days', courierName: 'TRAK National Mock' },
] as const;

export interface SizeConversionRow {
  eu: number;
  uk: number;
  usMen: number;
  usWomen: number;
  footCm: number;
}

export const SHOE_SIZE_CONVERSION: readonly SizeConversionRow[] = [
  { eu: 37, uk: 4, usMen: 5, usWomen: 6.5, footCm: 23.5 },
  { eu: 38, uk: 5, usMen: 6, usWomen: 7.5, footCm: 24.1 },
  { eu: 39, uk: 6, usMen: 6.5, usWomen: 8, footCm: 24.8 },
  { eu: 40, uk: 6.5, usMen: 7, usWomen: 8.5, footCm: 25.4 },
  { eu: 41, uk: 7.5, usMen: 8, usWomen: 9.5, footCm: 26.0 },
  { eu: 42, uk: 8, usMen: 9, usWomen: 10.5, footCm: 26.7 },
  { eu: 43, uk: 9, usMen: 10, usWomen: 11.5, footCm: 27.3 },
  { eu: 44, uk: 9.5, usMen: 10.5, usWomen: 12, footCm: 28.0 },
  { eu: 45, uk: 10.5, usMen: 11.5, usWomen: 13, footCm: 28.6 },
] as const;

export const PAYMENT_METHODS = ['COD', 'CARD_TEST', 'BANK_TRANSFER'] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export const PAYMENT_STATUSES = ['PENDING', 'PAID', 'FAILED', 'REFUNDED'] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

export const FULFILLMENT_STATUSES = [
  'PENDING',
  'CONFIRMED',
  'PACKED',
  'SHIPPED',
  'DELIVERED',
  'CANCELLED',
] as const;
export type FulfillmentStatus = (typeof FULFILLMENT_STATUSES)[number];

export const ORDER_STATUSES = FULFILLMENT_STATUSES;

export const ALLOWED_FULFILLMENT_TRANSITIONS: Record<FulfillmentStatus, readonly FulfillmentStatus[]> = {
  PENDING: ['CONFIRMED', 'CANCELLED'],
  CONFIRMED: ['PACKED', 'CANCELLED'],
  PACKED: ['SHIPPED', 'CANCELLED'],
  SHIPPED: ['DELIVERED'],
  DELIVERED: [],
  CANCELLED: [],
};

export function canTransitionFulfillment(
  from: FulfillmentStatus,
  to: FulfillmentStatus
): boolean {
  if (from === to) return true;
  return ALLOWED_FULFILLMENT_TRANSITIONS[from].includes(to);
}

export function transitionOrderStatus(
  from: FulfillmentStatus,
  to: FulfillmentStatus
): FulfillmentStatus {
  if (!canTransitionFulfillment(from, to)) {
    throw new Error(`Invalid order status transition from ${from} to ${to}`);
  }
  return to;
}

export const STORE_CATEGORIES = [
  'mens-shoes',
  'womens-shoes',
  'limited-drops',
  'trail-running',
  'court-classics',
] as const;
export type StoreCategory = (typeof STORE_CATEGORIES)[number];

export const ADMIN_ROLES = [
  'OWNER',
  'ADMIN',
  'PRODUCT_MANAGER',
  'ORDER_MANAGER',
  'ANALYST',
  'DEMO_ADMIN',
] as const;
export type AdminRole = (typeof ADMIN_ROLES)[number];

export type AdminPermission =
  | 'dashboard:read'
  | 'products:read'
  | 'products:write'
  | 'inventory:write'
  | 'orders:read'
  | 'orders:write'
  | 'customers:read'
  | 'customers:write'
  | 'discounts:write'
  | 'cms:write'
  | 'audit:read'
  | 'settings:write'
  | 'staff:manage'
  | 'demo:reset';

export const ROLE_PERMISSIONS: Record<AdminRole, readonly AdminPermission[]> = {
  OWNER: [
    'dashboard:read',
    'products:read',
    'products:write',
    'inventory:write',
    'orders:read',
    'orders:write',
    'customers:read',
    'customers:write',
    'discounts:write',
    'cms:write',
    'audit:read',
    'settings:write',
    'staff:manage',
    'demo:reset',
  ],
  ADMIN: [
    'dashboard:read',
    'products:read',
    'products:write',
    'inventory:write',
    'orders:read',
    'orders:write',
    'customers:read',
    'customers:write',
    'discounts:write',
    'cms:write',
    'audit:read',
    'settings:write',
    'staff:manage',
  ],
  PRODUCT_MANAGER: ['dashboard:read', 'products:read', 'products:write', 'inventory:write'],
  ORDER_MANAGER: ['dashboard:read', 'orders:read', 'orders:write', 'customers:read'],
  ANALYST: ['dashboard:read', 'products:read', 'orders:read', 'customers:read', 'audit:read'],
  DEMO_ADMIN: [
    'dashboard:read',
    'products:read',
    'products:write',
    'inventory:write',
    'orders:read',
    'orders:write',
    'customers:read',
    'discounts:write',
    'cms:write',
    'audit:read',
  ],
};

export function hasPermission(role: AdminRole, permission: AdminPermission): boolean {
  return ROLE_PERMISSIONS[role]?.includes(permission) ?? false;
}

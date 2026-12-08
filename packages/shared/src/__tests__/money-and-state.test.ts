import { describe, expect, it } from 'vitest';
import {
  calculateOrderTotals,
  canTransitionFulfillment,
  checkoutSchema,
  discountCreateSchema,
  formatPKR,
  hasPermission,
  orderEntitySchema,
  pakistanPhoneSchema,
  paisaToPkr,
  pkrToPaisa,
  productEntitySchema,
  stockMovementEntitySchema,
  transitionOrderStatus,
  userEntitySchema,
} from '../index.js';

describe('@trak/shared money, state machine, and Zod schema rules', () => {
  it('converts PKR to integer paisa and formats cleanly without floats', () => {
    expect(pkrToPaisa(18500)).toBe(1_850_000);
    expect(paisaToPkr(1_850_000)).toBe(18500);
    expect(Number.isInteger(pkrToPaisa(19999))).toBe(true);
    expect(formatPKR(1_850_000)).toBe('PKR 18,500');
  });

  it('calculates percentage, fixed, capped, and free-shipping totals strictly in integer paisa', () => {
    const capped = calculateOrderTotals({
      items: [{ unitPricePaisa: 900_000, quantity: 2 }], // PKR 18,000
      city: 'Karachi',
      discount: {
        code: 'TRAK10',
        type: 'PERCENTAGE',
        value: 20,
        minOrderPaisa: 500_000,
        maxDiscountPaisa: 200_000, // cap PKR 2,000
      },
    });
    expect(capped.subtotalPaisa).toBe(1_800_000);
    expect(capped.discountPaisa).toBe(200_000);
    expect(capped.shippingPaisa).toBe(0);
    expect(capped.totalPaisa).toBe(1_600_000);
    expect(Number.isInteger(capped.totalPaisa)).toBe(true);

    const fixedBelowThreshold = calculateOrderTotals({
      items: [{ unitPricePaisa: 900_000, quantity: 1 }], // PKR 9,000
      city: 'Lahore',
      discount: {
        code: 'KARACHI500',
        type: 'FIXED',
        value: 50_000,
        minOrderPaisa: 500_000,
      },
    });
    expect(fixedBelowThreshold.discountPaisa).toBe(50_000);
    expect(fixedBelowThreshold.shippingPaisa).toBe(35_000);
    expect(fixedBelowThreshold.totalPaisa).toBe(885_000);
    expect(fixedBelowThreshold.qualifiedForFreeShipping).toBe(false);

    const freeShipCoupon = calculateOrderTotals({
      items: [{ unitPricePaisa: 800_000, quantity: 1 }],
      city: 'Quetta',
      discount: {
        code: 'FREESHIP',
        type: 'FREE_SHIPPING',
        value: 0,
        minOrderPaisa: 0,
      },
    });
    expect(freeShipCoupon.shippingPaisa).toBe(0);
    expect(freeShipCoupon.qualifiedForFreeShipping).toBe(true);
  });

  it('enforces valid order fulfillment state transitions as a pure state machine', () => {
    expect(canTransitionFulfillment('PENDING', 'CONFIRMED')).toBe(true);
    expect(transitionOrderStatus('PENDING', 'CONFIRMED')).toBe('CONFIRMED');
    expect(transitionOrderStatus('CONFIRMED', 'PACKED')).toBe('PACKED');
    expect(transitionOrderStatus('PACKED', 'SHIPPED')).toBe('SHIPPED');
    expect(transitionOrderStatus('SHIPPED', 'DELIVERED')).toBe('DELIVERED');
    expect(canTransitionFulfillment('DELIVERED', 'CANCELLED')).toBe(false);
    expect(() => transitionOrderStatus('DELIVERED', 'CANCELLED')).toThrow(
      /Invalid order status transition/
    );
    expect(() => transitionOrderStatus('CANCELLED', 'CONFIRMED')).toThrow(
      /Invalid order status transition/
    );
  });

  it('validates Pakistan mobile numbers (+92 and 03XX)', () => {
    expect(pakistanPhoneSchema.parse('0300-1234567')).toBe('03001234567');
    expect(pakistanPhoneSchema.parse('+92 321 9876543')).toBe('+923219876543');
    expect(() => pakistanPhoneSchema.parse('12345')).toThrow();
  });

  it('enforces RBAC role permissions', () => {
    expect(hasPermission('ANALYST', 'products:write')).toBe(false);
    expect(hasPermission('ANALYST', 'dashboard:read')).toBe(true);
    expect(hasPermission('ORDER_MANAGER', 'orders:write')).toBe(true);
    expect(hasPermission('PRODUCT_MANAGER', 'orders:write')).toBe(false);
  });

  it('validates canonical entity and request Zod schemas', () => {
    const now = new Date().toISOString();

    expect(
      userEntitySchema.parse({
        id: 'usr_1',
        name: 'Ayesha Siddiqui',
        email: 'ayesha@trak.demo',
        role: 'CUSTOMER',
        phone: '+923001234567',
        savedAddresses: [],
        notes: [],
        createdAt: now,
        updatedAt: now,
      }).role
    ).toBe('CUSTOMER');

    expect(
      productEntitySchema.parse({
        id: 'prod_1',
        title: 'TRAK Apex 01',
        slug: 'trak-apex-01',
        subtitle: 'Architectural runner',
        description: 'Built for coastal concrete cadence and daily durability.',
        category: 'limited-drops',
        collectionSlug: 'monolith-drops',
        tags: ['runner'],
        pricePaisa: 2_450_000,
        compareAtPricePaisa: null,
        images: ['/images/editorial/hero-kinetic-asphalt.jpg'],
        status: 'PUBLISHED',
        isNewArrival: true,
        isFeatured: true,
        dropEndsAt: null,
        story: {
          kicker: 'Edition 01',
          origin: 'Designed in Karachi for daily city miles.',
          inspiration: 'Brutalist concrete colonnades.',
          materials: ['Full-grain leather upper'],
          construction: '360-degree cupsole stitch construction.',
          designDetails: ['Waxed cotton laces'],
        },
        seo: { metaTitle: '', metaDescription: '', ogImage: '' },
        ratingAverage: 4.8,
        reviewCount: 4,
        createdAt: now,
        updatedAt: now,
      }).pricePaisa
    ).toBe(2_450_000);

    expect(
      orderEntitySchema.parse({
        id: 'ord_1',
        orderNumber: 'TRK-2026-1001',
        userId: null,
        guestEmail: 'ayesha@trak.demo',
        shippingAddress: {
          fullName: 'Ayesha Siddiqui',
          phone: '03001234567',
          province: 'Sindh',
          city: 'Karachi',
          area: 'Clifton Block 4',
        },
        items: [
          {
            productId: 'prod_1',
            productSlug: 'trak-apex-01',
            title: 'TRAK Apex 01',
            variantSku: 'TRK-88-CRB-42',
            colorName: 'Crimson Basalt',
            sizeEu: 42,
            image: '/images/editorial/hero-kinetic-asphalt.jpg',
            unitPricePaisa: 2_450_000,
            quantity: 1,
            lineTotalPaisa: 2_450_000,
          },
        ],
        subtotalPaisa: 2_450_000,
        discountPaisa: 0,
        shippingPaisa: 0,
        totalPaisa: 2_450_000,
        paymentMethod: 'CARD_TEST',
        paymentStatus: 'PAID',
        fulfillmentStatus: 'CONFIRMED',
        idempotencyKey: 'idem-12345678',
        trackingNumber: 'TRKPK991122',
        createdAt: now,
        updatedAt: now,
      }).orderNumber
    ).toBe('TRK-2026-1001');

    expect(
      stockMovementEntitySchema.parse({
        id: 'sm_1',
        productId: 'prod_1',
        variantId: 'var_1',
        sku: 'TRK-88-CRB-42',
        delta: -1,
        previousStock: 4,
        newStock: 3,
        reason: 'ORDER_RESERVE',
        createdAt: now,
      }).delta
    ).toBe(-1);

    expect(() =>
      checkoutSchema.parse({
        email: 'bad-email',
        shippingAddress: {
          fullName: 'A',
          phone: 'invalid',
          province: 'Sindh',
          city: 'Karachi',
          area: 'Clifton',
        },
        paymentMethod: 'COD',
        idempotencyKey: 'short',
        items: [],
      })
    ).toThrow();

    expect(
      discountCreateSchema.parse({
        code: 'trak10',
        description: '10% launch credit',
        type: 'PERCENTAGE',
        value: 10,
        minOrderPaisa: 1_000_000,
        expiresAt: now,
      }).code
    ).toBe('TRAK10');
  });
});

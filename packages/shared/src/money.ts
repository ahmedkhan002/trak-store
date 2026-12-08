import {
  CURRENCY_CODE,
  FREE_SHIPPING_THRESHOLD_PAISA,
  PAKISTAN_CITY_RATES,
  PAISA_PER_PKR,
  type CityCourierRate,
} from './constants.js';

export function pkrToPaisa(pkr: number): number {
  return Math.round(pkr * PAISA_PER_PKR);
}

export function paisaToPkr(paisa: number): number {
  return Math.round(paisa / PAISA_PER_PKR);
}

export function formatPKR(paisa: number): string {
  const pkr = paisaToPkr(paisa);
  return `${CURRENCY_CODE} ${pkr.toLocaleString('en-PK')}`;
}

export function getCityCourierInfo(city: string): CityCourierRate {
  const normalized = city.trim().toLowerCase();
  const match = PAKISTAN_CITY_RATES.find((c) => c.city.toLowerCase() === normalized);
  return (
    match ?? {
      city: city.trim() || 'Other City',
      province: 'Punjab',
      ratePaisa: 50_000,
      etaDays: '4–6 business days',
      courierName: 'TRAK National Mock',
    }
  );
}

export interface DiscountInput {
  code: string;
  type: 'PERCENTAGE' | 'FIXED' | 'FREE_SHIPPING';
  value: number; // percentage (1-90) or fixed paisa
  minOrderPaisa: number;
  maxDiscountPaisa?: number | null;
}

export interface TotalsCalculationInput {
  items: ReadonlyArray<{ unitPricePaisa: number; quantity: number }>;
  city: string;
  discount?: DiscountInput | null;
  freeShippingThresholdPaisa?: number;
  shippingRateOverridePaisa?: number;
}

export interface TotalsCalculationResult {
  subtotalPaisa: number;
  discountPaisa: number;
  shippingPaisa: number;
  totalPaisa: number;
  freeShippingRemainingPaisa: number;
  qualifiedForFreeShipping: boolean;
}

export function calculateOrderTotals(input: TotalsCalculationInput): TotalsCalculationResult {
  const subtotalPaisa = input.items.reduce(
    (sum, item) => sum + Math.max(0, Math.trunc(item.unitPricePaisa)) * Math.max(0, Math.trunc(item.quantity)),
    0
  );

  let discountPaisa = 0;
  let freeShippingByCoupon = false;

  if (input.discount && subtotalPaisa >= input.discount.minOrderPaisa) {
    if (input.discount.type === 'PERCENTAGE') {
      const raw = Math.round((subtotalPaisa * input.discount.value) / 100);
      discountPaisa =
        input.discount.maxDiscountPaisa != null
          ? Math.min(raw, input.discount.maxDiscountPaisa)
          : raw;
    } else if (input.discount.type === 'FIXED') {
      discountPaisa = Math.min(subtotalPaisa, Math.max(0, Math.trunc(input.discount.value)));
    } else if (input.discount.type === 'FREE_SHIPPING') {
      freeShippingByCoupon = true;
    }
  }

  discountPaisa = Math.min(discountPaisa, subtotalPaisa);
  const netSubtotalPaisa = subtotalPaisa - discountPaisa;

  const freeThreshold =
    input.freeShippingThresholdPaisa != null
      ? Math.max(0, Math.trunc(input.freeShippingThresholdPaisa))
      : FREE_SHIPPING_THRESHOLD_PAISA;

  const qualifiedForFreeShipping =
    netSubtotalPaisa >= freeThreshold || freeShippingByCoupon || subtotalPaisa === 0;
  const courier = getCityCourierInfo(input.city);
  const baseShippingRate =
    input.shippingRateOverridePaisa != null
      ? Math.max(0, Math.trunc(input.shippingRateOverridePaisa))
      : courier.ratePaisa;
  const shippingPaisa = qualifiedForFreeShipping ? 0 : baseShippingRate;
  const freeShippingRemainingPaisa = Math.max(0, freeThreshold - netSubtotalPaisa);

  return {
    subtotalPaisa,
    discountPaisa,
    shippingPaisa,
    totalPaisa: netSubtotalPaisa + shippingPaisa,
    freeShippingRemainingPaisa,
    qualifiedForFreeShipping,
  };
}

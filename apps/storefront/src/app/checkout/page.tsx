'use client';

import React, { Suspense, useEffect, useMemo, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { AlertCircle, ArrowLeft, ArrowRight, Check, CheckCircle2, Lock, Truck, Upload } from 'lucide-react';
import {
  PAKISTAN_CITY_RATES,
  PAKISTAN_PROVINCES,
  calculateOrderTotals,
  formatPKR,
  pakistanPhoneSchema,
  type PaymentMethod,
} from '@trak/shared';
import { trackBeginCheckout } from '@/lib/analytics';
import { apiFetch } from '@/lib/api';
import { CouponInput, type ValidatedCoupon } from '@/components/CouponInput';
import { useStore } from '@/components/StoreProvider';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';

type CheckoutStep = 1 | 2 | 3;

interface ShippingQuote {
  courierName: string;
  etaDays: string;
  ratePaisa: number;
}

function CheckoutFormContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { cart, user, accessToken, clearCart, notify } = useStore();

  const defaultAddr = user?.savedAddresses?.[0];

  const [step, setStep] = useState<CheckoutStep>(1);
  const [email, setEmail] = useState(user?.email || '');
  const [fullName, setFullName] = useState(defaultAddr?.fullName || user?.name || '');
  const [phone, setPhone] = useState(defaultAddr?.phone || user?.phone || '');
  const [province, setProvince] = useState(defaultAddr?.province || 'Sindh');
  const [city, setCity] = useState(defaultAddr?.city || 'Karachi');
  const [area, setArea] = useState(defaultAddr?.area || '');
  const [landmark, setLandmark] = useState(defaultAddr?.landmark || '');
  const [postalCode, setPostalCode] = useState(defaultAddr?.postalCode || '');

  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [quote, setQuote] = useState<ShippingQuote | null>(null);
  const [quoteLoading, setQuoteLoading] = useState(false);

  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('COD');
  const [cardTestOutcome, setCardTestOutcome] = useState<'SUCCEED' | 'FAIL'>('SUCCEED');
  const [bankTransferRef, setBankTransferRef] = useState('');
  const [bankProofUrl, setBankProofUrl] = useState('');
  const [uploadingProof, setUploadingProof] = useState(false);

  const [appliedDiscount, setAppliedDiscount] = useState<ValidatedCoupon | null>(null);
  const [idempotencyKey] = useState(() => `chk_${crypto.randomUUID()}`);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');

  useEffect(() => {
    if (user && !email) setEmail(user.email);
    if (user && !fullName) setFullName(user.savedAddresses?.[0]?.fullName || user.name);
    if (user && !phone) setPhone(user.savedAddresses?.[0]?.phone || user.phone || '');
    if (user?.savedAddresses?.[0] && !area) {
      const a = user.savedAddresses[0];
      setProvince(a.province);
      setCity(a.city);
      setArea(a.area);
      setLandmark(a.landmark || '');
      setPostalCode(a.postalCode || '');
    }
  }, [user, email, fullName, phone, area]);

  const totals = useMemo(
    () =>
      calculateOrderTotals({
        items: cart.map((c) => ({ unitPricePaisa: c.unitPricePaisa, quantity: c.quantity })),
        city,
        discount: appliedDiscount,
      }),
    [cart, city, appliedDiscount]
  );

  // Track begin_checkout once when items are present
  useEffect(() => {
    if (cart.length > 0) {
      trackBeginCheckout(
        totals.totalPaisa,
        cart.reduce((s, c) => s + c.quantity, 0)
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Auto-validate coupon if passed via URL query
  useEffect(() => {
    const initialCoupon = searchParams.get('coupon');
    if (!initialCoupon) return;
    apiFetch<{ coupon: ValidatedCoupon }>('/coupons/validate', {
      method: 'POST',
      body: JSON.stringify({ code: initialCoupon }),
    })
      .then((res) => setAppliedDiscount(res.coupon))
      .catch(() => {});
  }, [searchParams]);

  // Fetch authoritative server shipping quote whenever city or subtotal changes
  useEffect(() => {
    let active = true;
    setQuoteLoading(true);
    apiFetch<{ courier: ShippingQuote }>(
      `/shipping/quote?city=${encodeURIComponent(city)}&subtotalPaisa=${totals.subtotalPaisa}`
    )
      .then((res) => {
        if (active) setQuote(res.courier);
      })
      .catch(() => {
        if (active) setQuote(null);
      })
      .finally(() => {
        if (active) setQuoteLoading(false);
      });
    return () => {
      active = false;
    };
  }, [city, totals.subtotalPaisa]);

  const validateStep1 = (): boolean => {
    const errs: Record<string, string> = {};
    if (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      errs.email = 'Enter a valid email address';
    }
    if (fullName.trim().length < 2) {
      errs.fullName = 'Full name is required';
    }
    const phoneCheck = pakistanPhoneSchema.safeParse(phone);
    if (!phoneCheck.success) {
      errs.phone = phoneCheck.error.issues[0]?.message || 'Enter valid Pakistan mobile (03XXXXXXXXX)';
    }
    if (area.trim().length < 3) {
      errs.area = 'Enter street, block, or sector';
    }
    setFieldErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleNextStep = () => {
    setFormError('');
    if (step === 1) {
      if (!validateStep1()) return;
      setStep(2);
    } else if (step === 2) {
      setStep(3);
    }
  };

  const handleProofUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingProof(true);
    try {
      const form = new FormData();
      form.append('file', file);
      const res = await apiFetch<{ url: string }>('/uploads', {
        method: 'POST',
        body: form,
      });
      setBankProofUrl(res.url);
      notify('Transfer proof attached', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Upload failed', 'error');
    } finally {
      setUploadingProof(false);
    }
  };

  const submitCheckout = async () => {
    if (submitting || cart.length === 0) return;
    setFormError('');
    if (!validateStep1()) {
      setStep(1);
      return;
    }

    const phoneCheck = pakistanPhoneSchema.safeParse(phone);
    if (!phoneCheck.success) {
      setStep(1);
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiFetch<{
        order: { orderNumber: string };
        sampleWebhook?: Record<string, unknown>;
      }>('/checkout', {
        method: 'POST',
        token: accessToken,
        body: JSON.stringify({
          email: email.trim(),
          shippingAddress: {
            fullName: fullName.trim(),
            phone: phoneCheck.data,
            province,
            city,
            area: area.trim(),
            landmark: landmark.trim(),
            postalCode: postalCode.trim(),
          },
          paymentMethod,
          couponCode: appliedDiscount?.code || '',
          idempotencyKey,
          items: cart.map((c) => ({
            productId: c.productId,
            variantSku: c.variantSku,
            quantity: c.quantity,
          })),
          bankTransferRef,
          bankProofUrl,
          cardTestOutcome,
        }),
      });

      if (res.sampleWebhook) {
        sessionStorage.setItem(
          `trak_webhook_${res.order.orderNumber}`,
          JSON.stringify(res.sampleWebhook)
        );
      }

      await clearCart();
      router.push(
        `/order-confirmation/${res.order.orderNumber}?email=${encodeURIComponent(email.trim())}`
      );
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Checkout could not be completed. Please retry.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (cart.length === 0) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-20 text-center">
        <h1 className="font-display text-3xl font-bold">Checkout</h1>
        <p className="text-sm text-[#575A63] mt-2">
          Your bag is empty. Add a pair before checking out.
        </p>
        <Link
          href="/shop"
          className="mt-6 min-h-11 px-6 bg-[#0E0F12] text-white text-xs font-semibold inline-flex items-center"
        >
          Browse Exhibition
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-[1440px] mx-auto px-4 md:px-8 py-12">
      <div className="border-b border-black/10 pb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <p className="text-xs font-medium text-[#575A63]">Guest Checkout Enabled · 3 Steps</p>
          <h1 className="font-display text-3xl font-bold text-[#0E0F12]">Checkout</h1>
        </div>
        <div className="text-xs text-[#0E0F12] bg-[#ECEAE4] border border-black/15 px-3 py-2 inline-flex items-center gap-2">
          <Lock className="w-3.5 h-3.5" />
          <span>Demo project, no real orders or payments</span>
        </div>
      </div>

      {/* 3-Step Indicator */}
      <nav aria-label="Checkout steps" className="grid grid-cols-3 gap-2 mt-6">
        {[
          { num: 1 as const, label: '1. Contact & Address' },
          { num: 2 as const, label: '2. Courier Delivery' },
          { num: 3 as const, label: '3. Simulated Payment' },
        ].map((s) => {
          const active = step === s.num;
          const completed = step > s.num;
          return (
            <button
              key={s.num}
              type="button"
              disabled={s.num > step}
              onClick={() => {
                if (s.num < step) setStep(s.num);
              }}
              aria-current={active ? 'step' : undefined}
              className={`min-h-11 px-3 border text-left text-xs font-semibold flex items-center justify-between transition-colors ${
                active
                  ? 'bg-[#0E0F12] text-white border-[#0E0F12]'
                  : completed
                    ? 'bg-white text-[#0E0F12] border-black/25 hover:border-[#0E0F12]'
                    : 'bg-[#ECEAE4] text-[#575A63] border-black/10 cursor-not-allowed'
              }`}
            >
              <span className="truncate">{s.label}</span>
              {completed && <Check className="w-3.5 h-3.5 text-[#15803D] shrink-0" />}
            </button>
          );
        })}
      </nav>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (step < 3) handleNextStep();
          else void submitCheckout();
        }}
        className="grid grid-cols-1 lg:grid-cols-12 gap-8 mt-8 items-start"
      >
        <div className="lg:col-span-7 space-y-6">
          {formError && (
            <div
              role="alert"
              className="p-4 bg-[#B53816]/10 border border-[#B53816] text-[#B53816] text-sm flex items-start justify-between gap-3"
            >
              <div className="flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{formError}</span>
              </div>
              <button
                type="button"
                onClick={() => void submitCheckout()}
                className="text-xs font-semibold underline shrink-0"
              >
                Retry
              </button>
            </div>
          )}

          {/* Step 1: Contact & Pakistani Address */}
          {step === 1 && (
            <section className="bg-white border border-black/10 p-6 space-y-4">
              <h2 className="font-display text-lg font-semibold">
                1. Contact & Pakistani Delivery Address
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <Input
                    label="Email Address"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@domain.com"
                    error={fieldErrors.email}
                  />
                </div>
                <Input
                  label="Full Name"
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Ayesha Siddiqui"
                  error={fieldErrors.fullName}
                />
                <Input
                  label="Mobile (+92 / 03XX)"
                  type="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="03001234567"
                  className="font-mono"
                  error={fieldErrors.phone}
                />
                <Select
                  label="Province"
                  value={province}
                  onChange={(e) => setProvince(e.target.value)}
                >
                  {PAKISTAN_PROVINCES.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </Select>
                <Select
                  label="City"
                  value={city}
                  onChange={(e) => {
                    const nextCity = e.target.value;
                    setCity(nextCity);
                    const rate = PAKISTAN_CITY_RATES.find((c) => c.city === nextCity);
                    if (rate) setProvince(rate.province);
                  }}
                >
                  {PAKISTAN_CITY_RATES.map((c) => (
                    <option key={c.city} value={c.city}>
                      {c.city} ({formatPKR(c.ratePaisa)})
                    </option>
                  ))}
                </Select>
                <div className="sm:col-span-2">
                  <Input
                    label="Area / Sector / Block"
                    type="text"
                    required
                    value={area}
                    onChange={(e) => setArea(e.target.value)}
                    placeholder="Block 4, Clifton / Gulberg III / Sector F-7"
                    error={fieldErrors.area}
                  />
                </div>
                <Input
                  label="Nearest Landmark (Optional)"
                  type="text"
                  value={landmark}
                  onChange={(e) => setLandmark(e.target.value)}
                  placeholder="Near Boat Basin Park"
                />
                <Input
                  label="Postal Code (5 digits, optional)"
                  type="text"
                  value={postalCode}
                  onChange={(e) => setPostalCode(e.target.value)}
                  placeholder="75600"
                  className="font-mono"
                />
              </div>
              <div className="pt-2 flex justify-end">
                <Button type="button" variant="primary" size="lg" onClick={handleNextStep}>
                  <span>Continue to Courier Delivery</span>
                  <ArrowRight className="w-4 h-4" />
                </Button>
              </div>
            </section>
          )}

          {/* Step 2: Delivery Method & City Rate */}
          {step === 2 && (
            <section className="bg-white border border-black/10 p-6 space-y-5">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-lg font-semibold">
                  2. Courier Rate & Delivery Window
                </h2>
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="text-xs font-semibold text-[#0E0F12] hover:underline"
                >
                  Edit Address
                </button>
              </div>

              <div className="p-4 bg-[#F7F6F2] border border-black/10 text-xs space-y-1">
                <p className="font-semibold text-[#0E0F12]">
                  {fullName} · {phone}
                </p>
                <p className="text-[#575A63]">
                  {area}, {city}, {province} {postalCode}
                </p>
              </div>

              <div className="p-5 border-2 border-[#0E0F12] bg-white flex items-start justify-between gap-4">
                <div className="flex items-start gap-3">
                  <Truck className="w-5 h-5 text-[#0E0F12] shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <p className="text-sm font-semibold text-[#0E0F12]">
                      {quoteLoading
                        ? `Calculating courier for ${city}...`
                        : quote?.courierName || `TRAK Courier (${city})`}
                    </p>
                    <p className="text-xs text-[#575A63]">
                      Estimated delivery: {quote?.etaDays || '2–3 business days'} · Tracked demo dispatch
                    </p>
                  </div>
                </div>
                <span className="font-mono text-sm font-bold text-[#0E0F12] tabular-nums">
                  {totals.shippingPaisa === 0 ? 'Complimentary' : formatPKR(totals.shippingPaisa)}
                </span>
              </div>

              <div className="flex items-center justify-between pt-2">
                <Button type="button" variant="secondary" onClick={() => setStep(1)}>
                  <ArrowLeft className="w-4 h-4" />
                  <span>Back</span>
                </Button>
                <Button type="button" variant="primary" size="lg" onClick={handleNextStep}>
                  <span>Continue to Payment</span>
                  <ArrowRight className="w-4 h-4" />
                </Button>
              </div>
            </section>
          )}

          {/* Step 3: Simulated Payment Gateway */}
          {step === 3 && (
            <section className="bg-white border border-black/10 p-6 space-y-5">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-lg font-semibold">3. Simulated Payment Method</h2>
                <button
                  type="button"
                  onClick={() => setStep(2)}
                  className="text-xs font-semibold text-[#0E0F12] hover:underline"
                >
                  Change Delivery
                </button>
              </div>
              <p className="text-xs text-[#575A63]">
                Portfolio test gateway only—real card numbers are never collected.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {[
                  { id: 'COD' as const, label: 'Cash on Delivery', desc: 'Pay courier at door' },
                  { id: 'CARD_TEST' as const, label: 'Card (Test Mode)', desc: 'Simulated instant auth' },
                  { id: 'BANK_TRANSFER' as const, label: 'Bank Transfer', desc: 'IBFT + proof upload' },
                ].map((pm) => (
                  <button
                    key={pm.id}
                    type="button"
                    aria-pressed={paymentMethod === pm.id}
                    onClick={() => setPaymentMethod(pm.id)}
                    className={`p-4 border text-left transition-colors ${
                      paymentMethod === pm.id
                        ? 'border-[#0E0F12] bg-[#F7F6F2]'
                        : 'border-black/15 hover:border-black/40'
                    }`}
                  >
                    <p className="text-xs font-semibold text-[#0E0F12]">{pm.label}</p>
                    <p className="text-xs text-[#575A63] mt-0.5">{pm.desc}</p>
                  </button>
                ))}
              </div>

              {paymentMethod === 'CARD_TEST' && (
                <div className="p-4 bg-[#ECEAE4] space-y-2">
                  <p className="text-xs font-semibold text-[#0E0F12]">Test Outcome Simulation</p>
                  <div className="flex flex-wrap gap-3">
                    <button
                      type="button"
                      onClick={() => setCardTestOutcome('SUCCEED')}
                      className={`min-h-10 px-3 text-xs font-medium border ${
                        cardTestOutcome === 'SUCCEED'
                          ? 'bg-[#0E0F12] text-white border-[#0E0F12]'
                          : 'bg-white border-black/15'
                      }`}
                    >
                      Simulate Payment Paid
                    </button>
                    <button
                      type="button"
                      onClick={() => setCardTestOutcome('FAIL')}
                      className={`min-h-10 px-3 text-xs font-medium border ${
                        cardTestOutcome === 'FAIL'
                          ? 'bg-[#B53816] text-white border-[#B53816]'
                          : 'bg-white border-black/15'
                      }`}
                    >
                      Simulate Payment Failed
                    </button>
                  </div>
                </div>
              )}

              {paymentMethod === 'BANK_TRANSFER' && (
                <div className="p-4 bg-[#ECEAE4] space-y-3 text-xs">
                  <p className="font-semibold text-[#0E0F12]">
                    Demo IBAN: PK00TRAK0000123456789012 (Meezan Demo)
                  </p>
                  <input
                    type="text"
                    value={bankTransferRef}
                    onChange={(e) => setBankTransferRef(e.target.value)}
                    placeholder="Transaction Reference (e.g. IBFT-98231)"
                    className="w-full min-h-10 px-3 bg-white border border-black/15 outline-none"
                  />
                  <div className="flex items-center gap-3">
                    <label className="min-h-10 px-4 bg-white border border-black/20 inline-flex items-center gap-2 cursor-pointer font-medium">
                      <Upload className="w-3.5 h-3.5" />
                      <span>{uploadingProof ? 'Uploading...' : 'Attach Proof Screenshot'}</span>
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        onChange={handleProofUpload}
                        className="sr-only"
                      />
                    </label>
                    {bankProofUrl && (
                      <span className="text-[#0E0F12] inline-flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5" /> Attached
                      </span>
                    )}
                  </div>
                </div>
              )}

              <div className="flex items-center justify-between pt-2">
                <Button type="button" variant="secondary" onClick={() => setStep(2)}>
                  <ArrowLeft className="w-4 h-4" />
                  <span>Back</span>
                </Button>
                <Button type="submit" variant="primary" size="lg" loading={submitting}>
                  {submitting
                    ? 'Confirming Atomic Stock...'
                    : `Place Demo Order · ${formatPKR(totals.totalPaisa)}`}
                </Button>
              </div>
            </section>
          )}
        </div>

        {/* Order Summary */}
        <aside className="lg:col-span-5 bg-white border border-black/10 p-6 space-y-5 lg:sticky lg:top-28">
          <h2 className="font-display text-lg font-semibold">Order Summary</h2>
          <div className="divide-y divide-black/10 max-h-64 overflow-y-auto">
            {cart.map((item) => (
              <div key={item.variantSku} className="py-3 flex items-center gap-3">
                <div className="relative w-14 h-14 bg-[#ECEAE4] shrink-0">
                  <Image src={item.image} alt={item.title} fill className="object-cover" sizes="56px" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-semibold truncate">{item.title}</p>
                  <p className="text-xs text-[#575A63]">
                    {item.colorName} · EU {item.sizeEu} × {item.quantity}
                  </p>
                </div>
                <span className="font-mono text-xs tabular-nums">
                  {formatPKR(item.unitPricePaisa * item.quantity)}
                </span>
              </div>
            ))}
          </div>

          <div className="border-t border-black/10 pt-4">
            <CouponInput
              subtotalPaisa={totals.subtotalPaisa}
              city={city}
              appliedCoupon={appliedDiscount}
              initialCode={searchParams.get('coupon') || ''}
              onApply={(coupon) => {
                setAppliedDiscount(coupon);
                notify(`Applied ${coupon.code}`, 'success');
              }}
              onClear={() => setAppliedDiscount(null)}
            />
          </div>

          <div className="space-y-2 text-sm border-t border-black/10 pt-4 tabular-nums">
            <div className="flex justify-between">
              <span className="text-[#575A63]">Subtotal</span>
              <span className="font-mono">{formatPKR(totals.subtotalPaisa)}</span>
            </div>
            {totals.discountPaisa > 0 && (
              <div className="flex justify-between text-[#0E0F12]">
                <span>Discount ({appliedDiscount?.code})</span>
                <span className="font-mono">- {formatPKR(totals.discountPaisa)}</span>
              </div>
            )}
            <div className="flex justify-between">
              <span className="text-[#575A63]">Courier ({city})</span>
              <span className="font-mono">
                {totals.shippingPaisa === 0 ? 'Complimentary' : formatPKR(totals.shippingPaisa)}
              </span>
            </div>
            <div className="flex justify-between text-base font-bold border-t border-black/10 pt-3">
              <span>Total (PKR)</span>
              <span className="font-mono">{formatPKR(totals.totalPaisa)}</span>
            </div>
          </div>

          <p className="text-xs text-[#575A63] text-center">
            Demo project, no real orders or payments. Server recalculates all totals.
          </p>
        </aside>
      </form>
    </div>
  );
}

export default function CheckoutPage() {
  return (
    <Suspense fallback={<div className="max-w-4xl mx-auto px-8 py-16 text-sm">Preparing checkout...</div>}>
      <CheckoutFormContent />
    </Suspense>
  );
}

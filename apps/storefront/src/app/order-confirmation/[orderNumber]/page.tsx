'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useParams, useSearchParams } from 'next/navigation';
import { AlertTriangle, CheckCircle2, Printer, ShieldCheck } from 'lucide-react';
import { formatPKR } from '@trak/shared';
import { trackPurchase } from '@/lib/analytics';
import { apiFetch } from '@/lib/api';
import { useStore } from '@/components/StoreProvider';

interface OrderConfirmResponse {
  order: {
    orderNumber: string;
    guestEmail: string;
    paymentMethod: string;
    paymentStatus: string;
    fulfillmentStatus: string;
    trackingNumber: string;
    subtotalPaisa: number;
    discountPaisa: number;
    shippingPaisa: number;
    totalPaisa: number;
    shippingAddress: {
      fullName: string;
      phone: string;
      province: string;
      city: string;
      area: string;
      landmark?: string;
    };
    items: Array<{
      title: string;
      variantSku: string;
      colorName: string;
      sizeEu: number;
      quantity: number;
      lineTotalPaisa: number;
    }>;
  };
  shipment?: {
    courierName: string;
    etaDays: string;
  };
}

export default function OrderConfirmationPage() {
  const params = useParams<{ orderNumber: string }>();
  const searchParams = useSearchParams();
  const { accessToken, notify } = useStore();
  const orderNumber = String(params.orderNumber || '').toUpperCase();
  const emailParam = searchParams.get('email') || '';

  const [data, setData] = useState<OrderConfirmResponse | null>(null);
  const [error, setError] = useState('');
  const [webhookStatus, setWebhookStatus] = useState('');
  const trackedPurchaseRef = useRef(false);

  const loadOrder = async () => {
    try {
      const qs = emailParam ? `?email=${encodeURIComponent(emailParam)}` : '';
      const res = await apiFetch<OrderConfirmResponse>(
        `/orders/confirm/${encodeURIComponent(orderNumber)}${qs}`,
        { token: accessToken }
      );
      setData(res);
      setError('');
      if (!trackedPurchaseRef.current && res.order.paymentStatus !== 'FAILED') {
        trackedPurchaseRef.current = true;
        trackPurchase(
          res.order.orderNumber,
          res.order.totalPaisa,
          res.order.paymentMethod
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load order');
    }
  };

  useEffect(() => {
    void loadOrder();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orderNumber, emailParam, accessToken]);

  const triggerSimulatedWebhook = async () => {
    const raw = sessionStorage.getItem(`trak_webhook_${orderNumber}`);
    if (!raw) {
      notify('Webhook signature payload only stored for newly placed session orders', 'info');
      return;
    }
    try {
      const res = await apiFetch<{ duplicate: boolean; paymentStatus: string }>(
        '/payments/webhook',
        { method: 'POST', body: raw }
      );
      setWebhookStatus(
        res.duplicate
          ? 'Duplicate eventId detected — idempotently ignored.'
          : `HMAC webhook verified -> Payment marked ${res.paymentStatus}.`
      );
      await loadOrder();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Webhook failed', 'error');
    }
  };

  if (error) {
    return (
      <div className="max-w-xl mx-auto px-4 py-20 text-center space-y-4">
        <h1 className="font-display text-2xl font-bold">Order Verification Required</h1>
        <p className="text-sm text-[#575A63]">{error}</p>
        <Link
          href={`/track?order=${encodeURIComponent(orderNumber)}`}
          className="inline-flex min-h-11 px-6 bg-[#0E0F12] text-white text-xs font-semibold items-center"
        >
          View Public Tracking Status
        </Link>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16 space-y-4">
        <div className="h-10 w-64 bg-[#ECEAE4] animate-pulse" />
        <div className="h-64 bg-white border border-black/10 animate-pulse" />
      </div>
    );
  }

  const { order, shipment } = data;
  const isPaymentFailed = order.paymentStatus === 'FAILED';

  return (
    <div className="max-w-3xl mx-auto px-4 md:px-8 py-12 space-y-8">
      {isPaymentFailed && (
        <div
          role="alert"
          className="p-5 bg-[#B53816]/10 border border-[#B53816] space-y-2 text-sm text-[#0E0F12]"
        >
          <p className="font-semibold text-[#B53816] inline-flex items-center gap-2">
            <AlertTriangle className="w-4 h-4" />
            <span>Simulated Card Authorization Failed</span>
          </p>
          <p className="text-xs text-[#575A63]">
            This order is recorded with payment status FAILED to demonstrate failure recovery. You can return to the catalog or simulate an HMAC webhook update below.
          </p>
        </div>
      )}

      <div className="bg-white border border-black/10 p-6 md:p-8 space-y-4">
        <div className="flex items-start justify-between gap-4">
          <div className="space-y-1">
            <p className="text-xs font-semibold text-[#0E0F12] inline-flex items-center gap-1.5">
              {isPaymentFailed ? (
                <>
                  <AlertTriangle className="w-4 h-4 text-[#B53816]" />
                  <span>Payment Attention Required</span>
                </>
              ) : (
                <>
                  <CheckCircle2 className="w-4 h-4 text-[#15803D]" />
                  <span>Demo Order Logged</span>
                </>
              )}
            </p>
            <h1 className="font-display text-2xl md:text-3xl font-bold font-mono tabular-nums">
              {order.orderNumber}
            </h1>
            <p className="text-xs text-[#575A63]">
              Confirmation sent to {order.guestEmail} · Demo project, no real orders or payments
            </p>
          </div>
          <button
            type="button"
            onClick={() => window.print()}
            className="min-h-10 px-4 border border-black/20 text-xs font-semibold inline-flex items-center gap-1.5 print:hidden"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Print</span>
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 py-4 border-y border-black/10 text-xs tabular-nums">
          <div>
            <p className="text-[#575A63]">Payment</p>
            <p className={`font-semibold mt-0.5 ${isPaymentFailed ? 'text-[#B53816]' : ''}`}>
              {order.paymentMethod} · {order.paymentStatus}
            </p>
          </div>
          <div>
            <p className="text-[#575A63]">Fulfillment</p>
            <p className="font-semibold mt-0.5">{order.fulfillmentStatus}</p>
          </div>
          <div>
            <p className="text-[#575A63]">Tracking ID</p>
            <p className="font-mono font-semibold mt-0.5">{order.trackingNumber}</p>
          </div>
          <div>
            <p className="text-[#575A63]">Courier ETA</p>
            <p className="font-semibold mt-0.5">{shipment?.etaDays || '2–3 days'}</p>
          </div>
        </div>

        <div className="divide-y divide-black/10">
          {order.items.map((item) => (
            <div key={item.variantSku} className="py-3 flex justify-between text-sm tabular-nums">
              <div>
                <p className="font-semibold">{item.title}</p>
                <p className="text-xs text-[#575A63]">
                  {item.colorName} · EU {item.sizeEu} × {item.quantity} ({item.variantSku})
                </p>
              </div>
              <span className="font-mono">{formatPKR(item.lineTotalPaisa)}</span>
            </div>
          ))}
        </div>

        <div className="border-t border-black/10 pt-4 space-y-1.5 text-sm tabular-nums">
          <div className="flex justify-between">
            <span className="text-[#575A63]">Subtotal</span>
            <span className="font-mono">{formatPKR(order.subtotalPaisa)}</span>
          </div>
          {order.discountPaisa > 0 && (
            <div className="flex justify-between">
              <span className="text-[#575A63]">Discount</span>
              <span className="font-mono">- {formatPKR(order.discountPaisa)}</span>
            </div>
          )}
          <div className="flex justify-between">
            <span className="text-[#575A63]">Shipping ({order.shippingAddress.city})</span>
            <span className="font-mono">
              {order.shippingPaisa === 0 ? 'Complimentary' : formatPKR(order.shippingPaisa)}
            </span>
          </div>
          <div className="flex justify-between font-bold text-base pt-2 border-t border-black/10">
            <span>Total</span>
            <span className="font-mono">{formatPKR(order.totalPaisa)}</span>
          </div>
        </div>

        <div className="pt-4 flex flex-wrap gap-3 print:hidden">
          <Link
            href={`/track?order=${encodeURIComponent(order.orderNumber)}`}
            className="min-h-11 px-5 bg-[#0E0F12] text-white text-xs font-semibold inline-flex items-center"
          >
            Track Shipment Timeline
          </Link>
          <button
            type="button"
            onClick={() => void triggerSimulatedWebhook()}
            className="min-h-11 px-5 border border-black/20 text-xs font-semibold inline-flex items-center gap-2 hover:bg-black/5"
          >
            <ShieldCheck className="w-4 h-4" />
            <span>Fire HMAC Payment Webhook (Test Idempotency)</span>
          </button>
        </div>
        {webhookStatus && (
          <p className="text-xs font-mono bg-[#ECEAE4] p-3 text-[#0E0F12]">{webhookStatus}</p>
        )}
      </div>
    </div>
  );
}

'use client';

import React, { use, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Printer, RotateCcw, Truck } from 'lucide-react';
import {
  ALLOWED_FULFILLMENT_TRANSITIONS,
  formatPKR,
  paisaToPkr,
  PAYMENT_STATUSES,
  pkrToPaisa,
  type FulfillmentStatus,
  type PaymentStatus,
} from '@trak/shared';
import { useAdminAuth } from '@/components/AdminAuthProvider';
import { AdminShell } from '@/components/AdminShell';
import type { AdminOrder, AdminPayment, AdminShipment } from '@/components/AdminTypes';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { Dialog } from '@/components/ui/Dialog';
import { FormField, inputBaseClass } from '@/components/ui/FormField';
import { Select } from '@/components/ui/Select';
import { StatusPill } from '@/components/ui/StatusPill';
import { Tabs } from '@/components/ui/Tabs';

export default function OrderDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const { apiFetch, token, can, isDemoAdmin, notify } = useAdminAuth();
  const canWrite = can('orders:write');

  const [order, setOrder] = useState<AdminOrder | null>(null);
  const [shipment, setShipment] = useState<AdminShipment | null>(null);
  const [payment, setPayment] = useState<AdminPayment | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [viewMode, setViewMode] = useState('operations');
  const [trackingDraft, setTrackingDraft] = useState('');
  const [paymentDraft, setPaymentDraft] = useState<PaymentStatus>('PENDING');
  const [noteDraft, setNoteDraft] = useState('');
  const [busy, setBusy] = useState(false);

  const [cancelTarget, setCancelTarget] = useState<FulfillmentStatus | null>(null);
  const [refundOpen, setRefundOpen] = useState(false);
  const [refundPkr, setRefundPkr] = useState<number>(0);
  const [refundReason, setRefundReason] = useState('');

  const loadOrder = useCallback(async () => {
    if (!token || !id) return;
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<{
        order: AdminOrder;
        shipment: AdminShipment | null;
        payment: AdminPayment | null;
      }>(`/admin/orders/${id}`);
      setOrder(res.order);
      setShipment(res.shipment);
      setPayment(res.payment);
      setTrackingDraft(res.order.trackingNumber || '');
      setPaymentDraft(res.order.paymentStatus);
      const remainingPaisa = Math.max(
        0,
        res.order.totalPaisa - (res.order.refundedPaisa || 0)
      );
      setRefundPkr(paisaToPkr(remainingPaisa));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load order');
    } finally {
      setLoading(false);
    }
  }, [token, id, apiFetch]);

  useEffect(() => {
    void loadOrder();
  }, [loadOrder]);

  const applyOrderPatch = async (payload: {
    fulfillmentStatus?: FulfillmentStatus;
    paymentStatus?: PaymentStatus;
    trackingNumber?: string;
    note?: string;
  }) => {
    if (!order || !canWrite) return;
    setBusy(true);
    try {
      await apiFetch(`/admin/orders/${order.id}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
      notify(`Order ${order.orderNumber} updated.`, 'success');
      setNoteDraft('');
      setCancelTarget(null);
      await loadOrder();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Order update failed', 'error');
    } finally {
      setBusy(false);
    }
  };

  const submitRefund = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!order || !canWrite || isDemoAdmin) return;
    if (!refundReason.trim() || refundReason.trim().length < 3) {
      notify('Enter a refund reason (at least 3 characters).', 'error');
      return;
    }
    const amountPaisa = pkrToPaisa(Math.max(1, Number(refundPkr) || 0));
    setBusy(true);
    try {
      await apiFetch(`/admin/orders/${order.id}/refund`, {
        method: 'POST',
        body: JSON.stringify({ amountPaisa, reason: refundReason.trim() }),
      });
      notify(`Issued ${formatPKR(amountPaisa)} refund on ${order.orderNumber}.`, 'success');
      setRefundOpen(false);
      setRefundReason('');
      await loadOrder();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Refund failed', 'error');
    } finally {
      setBusy(false);
    }
  };

  const allowedTransitions = order
    ? ALLOWED_FULFILLMENT_TRANSITIONS[order.fulfillmentStatus] || []
    : [];
  const remainingRefundable = order
    ? Math.max(0, order.totalPaisa - (order.refundedPaisa || 0))
    : 0;

  return (
    <AdminShell
      breadcrumbs={[
        { label: 'Dashboard', href: '/' },
        { label: 'Orders', href: '/orders' },
        { label: order?.orderNumber || 'Order Detail' },
      ]}
      requiredPermission="orders:read"
    >
      {loading ? (
        <div className="bg-white border border-[#E2DFD7] p-8 text-xs font-mono text-[#575A63]">
          Loading order dossier...
        </div>
      ) : error || !order ? (
        <div role="alert" className="bg-[#FEF2F2] border border-[#FECACA] p-6 text-xs text-[#991B1B]">
          {error || 'Order not found'}
        </div>
      ) : (
        <div className="space-y-5">
          {/* Header Strip */}
          <div className="bg-white border border-[#E2DFD7] p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4 no-print">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="font-display text-xl font-bold font-mono text-[#0E0F12]">
                  {order.orderNumber}
                </h1>
                <StatusPill value={order.fulfillmentStatus} />
                <StatusPill value={order.paymentStatus} />
              </div>
              <p className="text-xs text-[#575A63]">
                Placed {new Date(order.createdAt).toLocaleString()} · {order.guestEmail} ·{' '}
                {order.paymentMethod}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Link
                href="/orders"
                className="min-h-10 px-3 border border-[#E2DFD7] bg-white text-xs font-semibold inline-flex items-center hover:bg-[#F7F6F2]"
              >
                All Orders
              </Link>
              <button
                type="button"
                onClick={() => {
                  if (viewMode === 'operations') setViewMode('invoice');
                  setTimeout(() => window.print(), 60);
                }}
                className="min-h-10 px-3.5 border border-[#E2DFD7] bg-white text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-[#ECEAE4]"
              >
                <Printer className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Print Invoice / Slip</span>
              </button>
              <button
                type="button"
                disabled={
                  !canWrite ||
                  isDemoAdmin ||
                  busy ||
                  remainingRefundable === 0 ||
                  order.paymentStatus !== 'PAID'
                }
                title={
                  isDemoAdmin
                    ? 'Refunds are disabled for DEMO_ADMIN'
                    : order.paymentStatus !== 'PAID'
                      ? 'Only PAID orders can be refunded'
                      : remainingRefundable === 0
                        ? 'Order is already fully refunded'
                        : 'Issue partial or full refund'
                }
                onClick={() => setRefundOpen(true)}
                className="min-h-10 px-3.5 border border-[#FECACA] bg-[#FEF2F2] text-xs font-semibold text-[#991B1B] inline-flex items-center gap-1.5 hover:bg-[#FEE2E2] disabled:opacity-45 disabled:cursor-not-allowed"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{isDemoAdmin ? 'Refund (Disabled for Demo Admin)' : 'Issue Refund'}</span>
              </button>
            </div>
          </div>

          <div className="bg-white border border-[#E2DFD7] px-4 pt-2 no-print">
            <Tabs
              tabs={[
                { id: 'operations', label: 'Fulfillment & Operations' },
                { id: 'invoice', label: 'Printable Invoice' },
                { id: 'packing', label: 'Packing Slip' },
              ]}
              activeTab={viewMode}
              onChange={setViewMode}
            />
          </div>

          {/* VIEW 1: OPERATIONS */}
          {viewMode === 'operations' && (
            <div className="grid grid-cols-1 xl:grid-cols-3 gap-5 no-print">
              <div className="xl:col-span-2 space-y-5">
                {/* Pure State Machine Transitions */}
                <div className="bg-white border border-[#E2DFD7] p-4 sm:p-5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h2 className="font-display text-sm font-bold text-[#0E0F12]">
                        Fulfillment State Machine
                      </h2>
                      <p className="text-xs text-[#575A63]">
                        Only legal transitions from <strong>{order.fulfillmentStatus}</strong> are
                        permitted.
                      </p>
                    </div>
                    <StatusPill value={order.fulfillmentStatus} />
                  </div>

                  {allowedTransitions.length === 0 ? (
                    <p className="text-xs font-mono text-[#575A63] bg-[#F7F6F2] p-3 border border-[#E2DFD7]">
                      Terminal state reached ({order.fulfillmentStatus}). No further fulfillment
                      transitions are permitted.
                    </p>
                  ) : (
                    <div className="flex flex-wrap gap-2 pt-1">
                      {allowedTransitions.map((nextState) => {
                        const isCancel = nextState === 'CANCELLED';
                        const disabledForDemo = isCancel && isDemoAdmin;
                        return (
                          <button
                            key={nextState}
                            type="button"
                            disabled={!canWrite || busy || disabledForDemo}
                            title={
                              disabledForDemo
                                ? 'Cancellation disabled for DEMO_ADMIN'
                                : `Transition order to ${nextState}`
                            }
                            onClick={() => {
                              if (isCancel) {
                                setCancelTarget(nextState);
                              } else {
                                void applyOrderPatch({
                                  fulfillmentStatus: nextState,
                                  trackingNumber: trackingDraft.trim() || undefined,
                                  note: noteDraft.trim() || undefined,
                                });
                              }
                            }}
                            className={`min-h-10 px-4 text-xs font-semibold inline-flex items-center gap-2 disabled:opacity-45 disabled:cursor-not-allowed ${
                              isCancel
                                ? 'border border-[#FECACA] bg-[#FEF2F2] text-[#991B1B] hover:bg-[#FEE2E2]'
                                : 'bg-[#0E0F12] text-white hover:bg-[#23262E]'
                            }`}
                          >
                            <span>
                              {isCancel && isDemoAdmin
                                ? 'CANCELLED (Disabled for Demo Admin)'
                                : `Advance to ${nextState}`}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Line Items */}
                <div className="bg-white border border-[#E2DFD7]">
                  <div className="px-4 py-3 border-b border-[#E2DFD7] bg-[#F7F6F2] flex items-center justify-between">
                    <h2 className="font-display text-sm font-bold text-[#0E0F12]">
                      Line Items ({order.items.length})
                    </h2>
                    <span className="font-mono text-xs text-[#575A63]">
                      Snapshot pricing locked at purchase
                    </span>
                  </div>
                  <div className="divide-y divide-[#ECEAE4]">
                    {order.items.map((item) => (
                      <div
                        key={item.variantSku}
                        className="p-4 flex items-center justify-between gap-4 text-xs"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={item.image || '/images/products/p88-0.jpg'}
                            alt={item.title}
                            className="w-12 h-12 object-cover border border-[#E2DFD7] shrink-0"
                          />
                          <div className="min-w-0">
                            <p className="font-semibold text-[#0E0F12] truncate">{item.title}</p>
                            <p className="font-mono text-[11px] text-[#575A63]">
                              {item.variantSku} · {item.colorName} · EU {item.sizeEu}
                            </p>
                          </div>
                        </div>
                        <div className="text-right font-mono tabular-nums shrink-0">
                          <p className="font-semibold text-[#0E0F12]">
                            {formatPKR(item.lineTotalPaisa)}
                          </p>
                          <p className="text-[11px] text-[#575A63]">
                            {item.quantity} × {formatPKR(item.unitPricePaisa)}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                  <div className="p-4 border-t border-[#E2DFD7] bg-[#F7F6F2] space-y-1.5 text-xs font-mono tabular-nums">
                    <div className="flex justify-between">
                      <span className="text-[#575A63]">Subtotal</span>
                      <span>{formatPKR(order.subtotalPaisa)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#575A63]">
                        Discount {order.couponCode ? `(${order.couponCode})` : ''}
                      </span>
                      <span>-{formatPKR(order.discountPaisa)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#575A63]">Shipping</span>
                      <span>{formatPKR(order.shippingPaisa)}</span>
                    </div>
                    <div className="flex justify-between pt-2 border-t border-[#E2DFD7] font-bold text-sm text-[#0E0F12]">
                      <span>Order Total</span>
                      <span>{formatPKR(order.totalPaisa)}</span>
                    </div>
                    {(order.refundedPaisa || 0) > 0 && (
                      <div className="flex justify-between text-[#B53816] font-semibold">
                        <span>Refunded ({order.refundReason})</span>
                        <span>-{formatPKR(order.refundedPaisa || 0)}</span>
                      </div>
                    )}
                  </div>
                </div>

                {/* Shipment Timeline */}
                <div className="bg-white border border-[#E2DFD7] p-4 sm:p-5 space-y-3">
                  <div className="flex items-center justify-between border-b border-[#ECEAE4] pb-2.5">
                    <h2 className="font-display text-sm font-bold text-[#0E0F12] inline-flex items-center gap-2">
                      <Truck className="w-4 h-4" aria-hidden="true" />
                      Courier Tracking Timeline
                    </h2>
                    <span className="font-mono text-xs text-[#575A63]">
                      {shipment?.courierName || 'TRAK Dispatch'} · {order.trackingNumber}
                    </span>
                  </div>
                  {!shipment || shipment.timeline.length === 0 ? (
                    <p className="text-xs text-[#575A63]">No tracking scans recorded yet.</p>
                  ) : (
                    <div className="space-y-3">
                      {shipment.timeline.map((ev, i) => (
                        <div key={i} className="border-l-2 border-[#0E0F12] pl-3 text-xs space-y-0.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono font-bold text-[#0E0F12]">{ev.status}</span>
                            <span className="font-mono text-[10px] text-[#575A63]">
                              {new Date(ev.timestamp).toLocaleString()}
                            </span>
                          </div>
                          <p className="text-[#0E0F12]">{ev.message}</p>
                          <p className="font-mono text-[10px] text-[#575A63]">{ev.location}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Right Column: Payment, Tracking & Address */}
              <div className="space-y-5">
                <div className="bg-white border border-[#E2DFD7] p-4 space-y-3 text-xs">
                  <h2 className="font-display text-sm font-bold text-[#0E0F12] border-b border-[#ECEAE4] pb-2">
                    Tracking & Payment Controls
                  </h2>

                  <FormField id="ord-track" label="Courier Tracking Number">
                    <input
                      id="ord-track"
                      disabled={!canWrite || busy}
                      value={trackingDraft}
                      onChange={(e) => setTrackingDraft(e.target.value)}
                      className={`${inputBaseClass} font-mono`}
                    />
                  </FormField>

                  <FormField id="ord-pay-status" label="Payment Status">
                    <Select
                      id="ord-pay-status"
                      disabled={!canWrite || busy}
                      value={paymentDraft}
                      onChange={(e) => setPaymentDraft(e.target.value as PaymentStatus)}
                      options={PAYMENT_STATUSES.map((s) => ({ value: s, label: s }))}
                    />
                  </FormField>

                  <FormField id="ord-note" label="Internal Dispatch Note">
                    <input
                      id="ord-note"
                      disabled={!canWrite || busy}
                      value={noteDraft}
                      onChange={(e) => setNoteDraft(e.target.value)}
                      placeholder="Optional courier handoff note..."
                      className={inputBaseClass}
                    />
                  </FormField>

                  <button
                    type="button"
                    disabled={!canWrite || busy}
                    onClick={() =>
                      void applyOrderPatch({
                        trackingNumber: trackingDraft.trim(),
                        paymentStatus: paymentDraft,
                        note: noteDraft.trim() || undefined,
                      })
                    }
                    className="w-full min-h-10 bg-[#0E0F12] text-white font-semibold hover:bg-[#23262E] disabled:opacity-40"
                  >
                    Save Tracking & Payment Status
                  </button>

                  {payment && (
                    <div className="pt-3 border-t border-[#ECEAE4] space-y-1 font-mono text-[11px] text-[#575A63]">
                      <p>Ref: {payment.transactionRef}</p>
                      {payment.bankTransferRef && <p>IBAN Ref: {payment.bankTransferRef}</p>}
                      {payment.bankProofUrl && (
                        <a
                          href={payment.bankProofUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="text-[#0E0F12] underline block"
                        >
                          View Uploaded Transfer Receipt
                        </a>
                      )}
                    </div>
                  )}
                </div>

                <div className="bg-white border border-[#E2DFD7] p-4 space-y-2 text-xs">
                  <h2 className="font-display text-sm font-bold text-[#0E0F12] border-b border-[#ECEAE4] pb-2">
                    Pakistan Shipping Destination
                  </h2>
                  <p className="font-semibold text-[#0E0F12]">{order.shippingAddress.fullName}</p>
                  <p className="font-mono text-[#575A63]">{order.shippingAddress.phone}</p>
                  <p>{order.shippingAddress.area}</p>
                  {order.shippingAddress.landmark && (
                    <p className="text-[#575A63]">Landmark: {order.shippingAddress.landmark}</p>
                  )}
                  <p className="font-semibold">
                    {order.shippingAddress.city}, {order.shippingAddress.province}{' '}
                    {order.shippingAddress.postalCode}
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* VIEW 2: PRINTABLE INVOICE */}
          {viewMode === 'invoice' && (
            <div className="bg-white border border-[#E2DFD7] p-6 sm:p-10 space-y-6 print-sheet">
              <div className="flex flex-wrap justify-between gap-4 border-b border-[#0E0F12] pb-5">
                <div>
                  <p className="font-display text-xl font-bold tracking-[0.14em]">TRAK FOOTWEAR</p>
                  <p className="text-xs text-[#575A63] mt-1">
                    Clifton Studio Exhibition · Karachi, Pakistan · Demo Portfolio Order
                  </p>
                </div>
                <div className="text-right font-mono text-xs space-y-1">
                  <p className="text-base font-bold">INVOICE {order.orderNumber}</p>
                  <p>Date: {new Date(order.createdAt).toLocaleDateString()}</p>
                  <p>Payment: {order.paymentMethod} ({order.paymentStatus})</p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 text-xs">
                <div className="space-y-1">
                  <p className="font-mono uppercase text-[10px] text-[#575A63]">Billed & Shipped To</p>
                  <p className="font-semibold text-sm">{order.shippingAddress.fullName}</p>
                  <p>{order.shippingAddress.area}</p>
                  <p>
                    {order.shippingAddress.city}, {order.shippingAddress.province}{' '}
                    {order.shippingAddress.postalCode}
                  </p>
                  <p className="font-mono">Phone: {order.shippingAddress.phone}</p>
                  <p className="font-mono">Email: {order.guestEmail}</p>
                </div>
                <div className="space-y-1 sm:text-right font-mono">
                  <p className="uppercase text-[10px] text-[#575A63]">Courier Dispatch</p>
                  <p className="font-semibold">{shipment?.courierName || 'TRAK Standard Courier'}</p>
                  <p>Tracking: {order.trackingNumber}</p>
                  <p>Fulfillment: {order.fulfillmentStatus}</p>
                </div>
              </div>

              <table className="w-full text-xs text-left border-collapse tabular-nums">
                <thead>
                  <tr className="border-y border-[#0E0F12] bg-[#F7F6F2]">
                    <th className="py-2.5 px-3">SKU</th>
                    <th className="py-2.5 px-3">Silhouette</th>
                    <th className="py-2.5 px-3">Variant</th>
                    <th className="py-2.5 px-3 text-right">Qty</th>
                    <th className="py-2.5 px-3 text-right">Unit</th>
                    <th className="py-2.5 px-3 text-right">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2DFD7]">
                  {order.items.map((item) => (
                    <tr key={item.variantSku}>
                      <td className="py-2.5 px-3 font-mono">{item.variantSku}</td>
                      <td className="py-2.5 px-3 font-semibold">{item.title}</td>
                      <td className="py-2.5 px-3">
                        {item.colorName} / EU {item.sizeEu}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono">{item.quantity}</td>
                      <td className="py-2.5 px-3 text-right font-mono">
                        {formatPKR(item.unitPricePaisa)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono font-semibold">
                        {formatPKR(item.lineTotalPaisa)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              <div className="max-w-xs ml-auto space-y-1.5 text-xs font-mono tabular-nums pt-2">
                <div className="flex justify-between">
                  <span>Subtotal</span>
                  <span>{formatPKR(order.subtotalPaisa)}</span>
                </div>
                <div className="flex justify-between">
                  <span>Discount</span>
                  <span>-{formatPKR(order.discountPaisa)}</span>
                </div>
                <div className="flex justify-between">
                  <span>Courier Shipping</span>
                  <span>{formatPKR(order.shippingPaisa)}</span>
                </div>
                <div className="flex justify-between border-t border-[#0E0F12] pt-2 font-bold text-sm">
                  <span>Total (PKR)</span>
                  <span>{formatPKR(order.totalPaisa)}</span>
                </div>
              </div>
            </div>
          )}

          {/* VIEW 3: PACKING SLIP */}
          {viewMode === 'packing' && (
            <div className="bg-white border border-[#E2DFD7] p-6 sm:p-10 space-y-6 print-sheet">
              <div className="flex flex-wrap justify-between gap-4 border-b border-[#0E0F12] pb-4">
                <div>
                  <p className="font-display text-lg font-bold tracking-[0.14em]">
                    TRAK WAREHOUSE PACKING SLIP
                  </p>
                  <p className="font-mono text-xs text-[#575A63]">
                    Order {order.orderNumber} · Tracking {order.trackingNumber}
                  </p>
                </div>
                <div className="font-mono text-xs text-right">
                  <p className="font-bold">SHIP TO: {order.shippingAddress.city.toUpperCase()}</p>
                  <p>{order.shippingAddress.fullName}</p>
                  <p>{order.shippingAddress.phone}</p>
                </div>
              </div>

              <div className="text-xs border border-[#E2DFD7] p-3 bg-[#F7F6F2]">
                <strong>Destination:</strong> {order.shippingAddress.area}
                {order.shippingAddress.landmark ? ` (${order.shippingAddress.landmark})` : ''},{' '}
                {order.shippingAddress.city}, {order.shippingAddress.province}
              </div>

              <table className="w-full text-xs text-left border-collapse tabular-nums">
                <thead>
                  <tr className="border-y border-[#0E0F12]">
                    <th className="py-2.5 px-3">Pick Check</th>
                    <th className="py-2.5 px-3">SKU</th>
                    <th className="py-2.5 px-3">Product</th>
                    <th className="py-2.5 px-3">Color / EU Size</th>
                    <th className="py-2.5 px-3 text-right">Units</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2DFD7]">
                  {order.items.map((item) => (
                    <tr key={item.variantSku}>
                      <td className="py-3 px-3 font-mono">[ ]</td>
                      <td className="py-3 px-3 font-mono font-bold">{item.variantSku}</td>
                      <td className="py-3 px-3">{item.title}</td>
                      <td className="py-3 px-3">
                        {item.colorName} — EU {item.sizeEu}
                      </td>
                      <td className="py-3 px-3 text-right font-mono font-bold text-sm">
                        {item.quantity}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* Cancel Order Confirmation */}
          <ConfirmDialog
            open={Boolean(cancelTarget)}
            onClose={() => setCancelTarget(null)}
            onConfirm={async () => {
              if (!cancelTarget) return;
              await applyOrderPatch({
                fulfillmentStatus: cancelTarget,
                note: noteDraft.trim() || 'Cancelled by operations admin',
              });
            }}
            title={`Cancel Order ${order.orderNumber}?`}
            description="Cancelling this order will restock reserved SKUs back into inventory atomically."
            confirmLabel="Cancel & Restock Order"
            tone="danger"
            busy={busy}
          />

          {/* Refund Dialog */}
          <Dialog
            open={refundOpen}
            onClose={() => setRefundOpen(false)}
            title={`Issue Refund — ${order.orderNumber}`}
            subtitle={`Remaining refundable balance: ${formatPKR(remainingRefundable)}`}
            size="sm"
          >
            <form onSubmit={submitRefund} className="space-y-4">
              <FormField
                id="refund-pkr"
                label="Refund Amount (PKR)"
                required
                hint={`Max refundable: ${paisaToPkr(remainingRefundable)} PKR`}
              >
                <input
                  id="refund-pkr"
                  type="number"
                  min={1}
                  max={paisaToPkr(remainingRefundable)}
                  value={refundPkr}
                  onChange={(e) => setRefundPkr(Number(e.target.value))}
                  className={`${inputBaseClass} font-mono`}
                />
              </FormField>

              <FormField id="refund-reason" label="Refund Reason" required>
                <input
                  id="refund-reason"
                  type="text"
                  value={refundReason}
                  onChange={(e) => setRefundReason(e.target.value)}
                  placeholder="e.g. Sizing exchange credit / damaged box"
                  className={inputBaseClass}
                />
              </FormField>

              <div className="flex justify-end gap-2 pt-2 border-t border-[#ECEAE4]">
                <button
                  type="button"
                  onClick={() => setRefundOpen(false)}
                  className="min-h-10 px-4 border border-[#E2DFD7] text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="min-h-10 px-4 bg-[#B53816] text-white text-xs font-semibold hover:bg-[#962D10]"
                >
                  {busy ? 'Processing...' : 'Confirm Refund'}
                </button>
              </div>
            </form>
          </Dialog>
        </div>
      )}
    </AdminShell>
  );
}

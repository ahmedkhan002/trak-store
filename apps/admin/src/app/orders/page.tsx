'use client';

import React, { Suspense, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  formatPKR,
  FULFILLMENT_STATUSES,
  PAKISTAN_CITY_RATES,
  PAYMENT_METHODS,
  PAYMENT_STATUSES,
} from '@trak/shared';
import { useAdminAuth } from '@/components/AdminAuthProvider';
import { AdminShell } from '@/components/AdminShell';
import type { AdminOrder, PaginationMeta } from '@/components/AdminTypes';
import { DataTable, type DataTableColumn } from '@/components/ui/DataTable';
import { DateRangePicker } from '@/components/ui/DateRangePicker';
import { Select } from '@/components/ui/Select';
import { StatusPill } from '@/components/ui/StatusPill';

function OrdersListContent() {
  const { apiFetch, token, notify } = useAdminAuth();
  const router = useRouter();
  const searchParams = useSearchParams();

  const q = searchParams.get('q') || '';
  const status = searchParams.get('status') || '';
  const paymentStatus = searchParams.get('paymentStatus') || '';
  const paymentMethod = searchParams.get('paymentMethod') || '';
  const city = searchParams.get('city') || '';
  const from = searchParams.get('from') || '';
  const to = searchParams.get('to') || '';
  const sortKey = searchParams.get('sort') || 'createdAt';
  const sortOrder = (searchParams.get('order') === 'asc' ? 'asc' : 'desc') as 'asc' | 'desc';
  const page = Math.max(1, Number(searchParams.get('page') || 1));

  const [searchDraft, setSearchDraft] = useState(q);
  const [orders, setOrders] = useState<AdminOrder[]>([]);
  const [pagination, setPagination] = useState<PaginationMeta>({
    page: 1,
    limit: 20,
    total: 0,
    totalPages: 1,
  });
  const [loading, setLoading] = useState(true);

  const updateParams = useCallback(
    (patch: Record<string, string | null>) => {
      const next = new URLSearchParams(searchParams.toString());
      for (const [k, v] of Object.entries(patch)) {
        if (!v) next.delete(k);
        else next.set(k, v);
      }
      if (!('page' in patch)) next.set('page', '1');
      const qs = next.toString();
      router.replace(qs ? `/orders?${qs}` : '/orders');
    },
    [searchParams, router]
  );

  useEffect(() => {
    setSearchDraft(q);
  }, [q]);

  const loadOrders = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (q) qs.set('q', q);
      if (status) qs.set('status', status);
      if (paymentStatus) qs.set('paymentStatus', paymentStatus);
      if (paymentMethod) qs.set('paymentMethod', paymentMethod);
      if (city) qs.set('city', city);
      if (from) qs.set('from', from);
      if (to) qs.set('to', to);
      qs.set('sort', sortKey);
      qs.set('order', sortOrder);
      qs.set('page', String(page));
      qs.set('limit', '20');

      const res = await apiFetch<{ orders: AdminOrder[]; pagination: PaginationMeta }>(
        `/admin/orders?${qs.toString()}`
      );
      setOrders(res.orders || []);
      setPagination(res.pagination);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to load orders', 'error');
    } finally {
      setLoading(false);
    }
  }, [token, q, status, paymentStatus, paymentMethod, city, from, to, sortKey, sortOrder, page, apiFetch, notify]);

  useEffect(() => {
    void loadOrders();
  }, [loadOrders]);

  const columns: DataTableColumn<AdminOrder>[] = [
    {
      key: 'orderNumber',
      header: 'Order #',
      sortable: true,
      hideable: false,
      render: (o) => (
        <Link
          href={`/orders/${o.id}`}
          className="font-mono font-bold text-[#0E0F12] hover:underline"
        >
          {o.orderNumber}
        </Link>
      ),
    },
    {
      key: 'customer',
      header: 'Customer & City',
      render: (o) => (
        <div>
          <p className="font-semibold text-[#0E0F12]">{o.shippingAddress.fullName}</p>
          <p className="text-[11px] text-[#575A63]">
            {o.shippingAddress.city} · {o.guestEmail}
          </p>
        </div>
      ),
    },
    {
      key: 'paymentMethod',
      header: 'Payment',
      render: (o) => (
        <div className="flex flex-col gap-1 items-start">
          <span className="font-mono text-[10px] text-[#575A63]">{o.paymentMethod}</span>
          <StatusPill value={o.paymentStatus} />
        </div>
      ),
    },
    {
      key: 'fulfillmentStatus',
      header: 'Fulfillment',
      render: (o) => <StatusPill value={o.fulfillmentStatus} />,
    },
    {
      key: 'totalPaisa',
      header: 'Total',
      sortable: true,
      align: 'right',
      render: (o) => (
        <div className="font-mono">
          <span className="font-semibold text-[#0E0F12]">{formatPKR(o.totalPaisa)}</span>
          {(o.refundedPaisa || 0) > 0 && (
            <p className="text-[10px] text-[#B53816]">-{formatPKR(o.refundedPaisa || 0)} ref</p>
          )}
        </div>
      ),
    },
    {
      key: 'createdAt',
      header: 'Placed',
      sortable: true,
      render: (o) => (
        <span className="font-mono text-[11px] text-[#575A63]">
          {new Date(o.createdAt).toLocaleDateString()}
        </span>
      ),
    },
    {
      key: 'actions',
      header: 'Detail',
      align: 'right',
      hideable: false,
      render: (o) => (
        <Link
          href={`/orders/${o.id}`}
          className="min-h-8 px-2.5 border border-[#E2DFD7] bg-white text-[11px] font-semibold inline-flex items-center hover:bg-[#ECEAE4]"
        >
          Manage
        </Link>
      ),
    },
  ];

  return (
    <AdminShell
      breadcrumbs={[{ label: 'Dashboard', href: '/' }, { label: 'Orders' }]}
      requiredPermission="orders:read"
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-display text-xl sm:text-2xl font-bold text-[#0E0F12]">
              Orders & Dispatch Console
            </h1>
            <p className="text-xs text-[#575A63]">
              Filter by fulfillment stage, Pakistan courier city, payment channel, and date window.
            </p>
          </div>
          <DateRangePicker
            showPresets={false}
            value={{ from, to }}
            onChange={(next) => updateParams({ from: next.from || null, to: next.to || null })}
          />
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            updateParams({ q: searchDraft.trim() || null });
          }}
          className="bg-white border border-[#E2DFD7] p-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5"
        >
          <input
            type="search"
            value={searchDraft}
            onChange={(e) => setSearchDraft(e.target.value)}
            placeholder="Order #, buyer, phone, tracking..."
            aria-label="Search orders"
            className="lg:col-span-2 min-h-10 px-3 text-xs border border-[#E2DFD7] focus:outline-none focus:border-[#0E0F12]"
          />
          <Select
            aria-label="Filter fulfillment status"
            value={status}
            onChange={(e) => updateParams({ status: e.target.value || null })}
            options={[
              { value: '', label: 'All fulfillment' },
              ...FULFILLMENT_STATUSES.map((s) => ({ value: s, label: s })),
            ]}
          />
          <Select
            aria-label="Filter payment status"
            value={paymentStatus}
            onChange={(e) => updateParams({ paymentStatus: e.target.value || null })}
            options={[
              { value: '', label: 'All payment states' },
              ...PAYMENT_STATUSES.map((s) => ({ value: s, label: s })),
            ]}
          />
          <Select
            aria-label="Filter payment method"
            value={paymentMethod}
            onChange={(e) => updateParams({ paymentMethod: e.target.value || null })}
            options={[
              { value: '', label: 'All channels' },
              ...PAYMENT_METHODS.map((m) => ({ value: m, label: m })),
            ]}
          />
          <div className="flex gap-2">
            <Select
              aria-label="Filter city"
              value={city}
              onChange={(e) => updateParams({ city: e.target.value || null })}
              options={[
                { value: '', label: 'All cities' },
                ...PAKISTAN_CITY_RATES.map((c) => ({ value: c.city, label: c.city })),
              ]}
            />
            {(q || status || paymentStatus || paymentMethod || city || from || to) && (
              <button
                type="button"
                onClick={() => router.replace('/orders')}
                className="min-h-10 px-3 border border-[#E2DFD7] text-xs font-medium hover:bg-[#F7F6F2] shrink-0"
              >
                Clear
              </button>
            )}
          </div>
        </form>

        <DataTable
          columns={columns}
          rows={orders}
          rowKey={(o) => o.id}
          loading={loading}
          sortKey={sortKey}
          sortOrder={sortOrder}
          onSortChange={(key) => {
            const nextOrder = sortKey === key && sortOrder === 'asc' ? 'desc' : 'asc';
            updateParams({ sort: key, order: nextOrder });
          }}
          pagination={pagination}
          onPageChange={(nextPage) => updateParams({ page: String(nextPage) })}
          toolbarExtra={
            <span className="font-mono text-[11px] text-[#575A63]">
              {pagination.total} orders matched
            </span>
          }
        />
      </div>
    </AdminShell>
  );
}

export default function AdminOrdersPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-[#F7F6F2] text-xs font-mono text-[#575A63]">
          Loading orders...
        </div>
      }
    >
      <OrdersListContent />
    </Suspense>
  );
}

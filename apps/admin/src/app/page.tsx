'use client';

import React, { useEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { ArrowRight, AlertTriangle } from 'lucide-react';
import { formatPKR } from '@trak/shared';
import { useAdminAuth } from '@/components/AdminAuthProvider';
import { AdminShell } from '@/components/AdminShell';
import type { DashboardPayload } from '@/components/AdminTypes';
import { DateRangePicker, type DateRangeValue } from '@/components/ui/DateRangePicker';
import { StatCard } from '@/components/ui/StatCard';
import { StatusPill } from '@/components/ui/StatusPill';

const SalesTrendChart = dynamic(
  () => import('@/components/charts/DashboardCharts').then((m) => m.SalesTrendChart),
  {
    ssr: false,
    loading: () => <div className="h-64 bg-[#F7F6F2] animate-pulse" />,
  }
);

const OrderStatusBreakdownChart = dynamic(
  () => import('@/components/charts/DashboardCharts').then((m) => m.OrderStatusBreakdownChart),
  {
    ssr: false,
    loading: () => <div className="h-64 bg-[#F7F6F2] animate-pulse" />,
  }
);

function defaultRange(): DateRangeValue {
  const to = new Date();
  const from = new Date(to.getTime() - 29 * 86400 * 1000);
  return {
    from: from.toISOString().slice(0, 10),
    to: to.toISOString().slice(0, 10),
  };
}

export default function AdminDashboardPage() {
  const { apiFetch, token, can } = useAdminAuth();
  const [range, setRange] = useState<DateRangeValue>(defaultRange);
  const [data, setData] = useState<DashboardPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!token) return;
    let active = true;
    setLoading(true);
    setError(null);
    apiFetch<DashboardPayload>(
      `/admin/dashboard?from=${encodeURIComponent(range.from)}&to=${encodeURIComponent(range.to)}`
    )
      .then((res) => {
        if (active) setData(res);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Failed to load dashboard');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [token, range, apiFetch]);

  return (
    <AdminShell
      breadcrumbs={[{ label: 'Operations Dashboard' }]}
      requiredPermission="dashboard:read"
    >
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-[#0E0F12]">
              Store Operations Overview
            </h1>
            <p className="text-xs text-[#575A63] mt-0.5">
              Live PKR revenue velocity, fulfillment distribution, low-stock risk, and best-selling silhouettes.
            </p>
          </div>
          <DateRangePicker value={range} onChange={setRange} />
        </div>

        {error && (
          <div role="alert" className="bg-[#FEF2F2] border border-[#FECACA] p-3 text-xs text-[#991B1B]">
            {error}
          </div>
        )}

        {/* 5 KPI Cards */}
        <section aria-label="Key store metrics" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <StatCard
            label="Gross Revenue"
            value={loading || !data ? '—' : formatPKR(data.metrics.revenuePaisa)}
            hint="Non-cancelled orders in range"
          />
          <StatCard
            label="Orders Placed"
            value={loading || !data ? '—' : data.metrics.totalOrders}
            hint="All fulfillment states"
            href={can('orders:read') ? '/orders' : undefined}
          />
          <StatCard
            label="Average Order Value"
            value={loading || !data ? '—' : formatPKR(data.metrics.aovPaisa)}
            hint="PKR per active order"
          />
          <StatCard
            label="Catalog & Customers"
            value={
              loading || !data
                ? '—'
                : `${data.metrics.totalProducts} / ${data.metrics.totalCustomers}`
            }
            hint={
              data?.metrics.newCustomers !== undefined
                ? `+${data.metrics.newCustomers} new customers in window`
                : 'Active SKUs & registered buyers'
            }
            href={can('products:read') ? '/products' : undefined}
          />
          <StatCard
            label="Low-Stock Alerts"
            value={loading || !data ? '—' : data.metrics.lowStockCount}
            hint="Variants at or below threshold"
            tone={(data?.metrics.lowStockCount || 0) > 0 ? 'warning' : 'success'}
            href={can('products:read') ? '/inventory?stockState=low' : undefined}
          />
        </section>

        {/* Charts Row */}
        <section className="grid grid-cols-1 xl:grid-cols-3 gap-4">
          <div className="xl:col-span-2 bg-white border border-[#E2DFD7] p-4 sm:p-5 space-y-4">
            <div className="flex items-center justify-between gap-2 border-b border-[#ECEAE4] pb-3">
              <div>
                <h2 className="font-display text-sm font-bold text-[#0E0F12]">
                  Revenue Trend
                </h2>
                <p className="text-[11px] text-[#575A63]">
                  Daily gross order intake ({range.from} to {range.to})
                </p>
              </div>
            </div>
            {loading || !data ? (
              <div className="h-64 bg-[#F7F6F2] animate-pulse" />
            ) : (
              <SalesTrendChart data={data.salesTrend} />
            )}
          </div>

          <div className="bg-white border border-[#E2DFD7] p-4 sm:p-5 space-y-4">
            <div className="border-b border-[#ECEAE4] pb-3">
              <h2 className="font-display text-sm font-bold text-[#0E0F12]">
                Fulfillment Status Breakdown
              </h2>
              <p className="text-[11px] text-[#575A63]">Pipeline share across selected window</p>
            </div>
            {loading || !data ? (
              <div className="h-64 bg-[#F7F6F2] animate-pulse" />
            ) : (
              <OrderStatusBreakdownChart breakdown={data.statusBreakdown || []} />
            )}
          </div>
        </section>

        {/* Bottom 3-Column Operational Panels */}
        <section className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {/* Best Sellers */}
          <div className="bg-white border border-[#E2DFD7] p-4 sm:p-5 space-y-3">
            <div className="flex items-center justify-between border-b border-[#ECEAE4] pb-2.5">
              <h2 className="font-display text-sm font-bold text-[#0E0F12]">Best Sellers</h2>
              {can('products:read') && (
                <Link href="/products" className="text-xs font-medium text-[#0E0F12] hover:underline inline-flex items-center gap-1">
                  Catalog <ArrowRight className="w-3 h-3" />
                </Link>
              )}
            </div>
            {loading || !data ? (
              <div className="space-y-2">
                {Array.from({ length: 4 }).map((_, i) => (
                  <div key={i} className="h-9 bg-[#F7F6F2] animate-pulse" />
                ))}
              </div>
            ) : data.bestSellers.length === 0 ? (
              <p className="text-xs text-[#575A63] py-6 text-center">No unit sales in selected dates.</p>
            ) : (
              <div className="divide-y divide-[#ECEAE4]">
                {data.bestSellers.map((item) => (
                  <div key={item.title} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <p className="font-semibold text-[#0E0F12] truncate">{item.title}</p>
                      <p className="font-mono text-[11px] text-[#575A63] tabular-nums">
                        {item.units} pairs sold
                      </p>
                    </div>
                    <span className="font-mono font-semibold text-[#0E0F12] tabular-nums shrink-0">
                      {formatPKR(item.revenuePaisa)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Low-Stock Alerts */}
          <div className="bg-white border border-[#E2DFD7] p-4 sm:p-5 space-y-3">
            <div className="flex items-center justify-between border-b border-[#ECEAE4] pb-2.5">
              <h2 className="font-display text-sm font-bold text-[#0E0F12] inline-flex items-center gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5 text-[#A16207]" aria-hidden="true" />
                Low-Stock Watchlist
              </h2>
              {can('products:read') && (
                <Link href="/inventory" className="text-xs font-medium text-[#0E0F12] hover:underline inline-flex items-center gap-1">
                  Adjust Stock <ArrowRight className="w-3 h-3" />
                </Link>
              )}
            </div>
            {loading || !data ? (
              <div className="space-y-2">
                {Array.from({ length: 4 }).map((_, i) => (
                  <div key={i} className="h-9 bg-[#F7F6F2] animate-pulse" />
                ))}
              </div>
            ) : data.lowStockAlerts.length === 0 ? (
              <p className="text-xs text-[#15803D] py-6 text-center">
                All SKUs are above configured low-stock thresholds.
              </p>
            ) : (
              <div className="divide-y divide-[#ECEAE4]">
                {data.lowStockAlerts.slice(0, 6).map((v) => (
                  <Link
                    key={v.id}
                    href={`/inventory?q=${encodeURIComponent(v.sku)}`}
                    className="py-2.5 flex items-center justify-between gap-2 text-xs hover:bg-[#F7F6F2] px-1 -mx-1"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-[#0E0F12] truncate">{v.productTitle}</p>
                      <p className="font-mono text-[11px] text-[#575A63]">
                        {v.sku} · {v.colorName} EU {v.sizeEu}
                      </p>
                    </div>
                    <StatusPill
                      value={v.stock === 0 ? 'OUT_OF_STOCK' : 'LOW_STOCK'}
                      label={`${v.stock} / ${v.lowStockThreshold}`}
                    />
                  </Link>
                ))}
              </div>
            )}
          </div>

          {/* Recent Orders */}
          <div className="bg-white border border-[#E2DFD7] p-4 sm:p-5 space-y-3">
            <div className="flex items-center justify-between border-b border-[#ECEAE4] pb-2.5">
              <h2 className="font-display text-sm font-bold text-[#0E0F12]">Recent Orders</h2>
              {can('orders:read') && (
                <Link href="/orders" className="text-xs font-medium text-[#0E0F12] hover:underline inline-flex items-center gap-1">
                  All Orders <ArrowRight className="w-3 h-3" />
                </Link>
              )}
            </div>
            {loading || !data ? (
              <div className="space-y-2">
                {Array.from({ length: 4 }).map((_, i) => (
                  <div key={i} className="h-9 bg-[#F7F6F2] animate-pulse" />
                ))}
              </div>
            ) : data.recentOrders.length === 0 ? (
              <p className="text-xs text-[#575A63] py-6 text-center">No recent orders recorded.</p>
            ) : (
              <div className="divide-y divide-[#ECEAE4]">
                {data.recentOrders.map((o) => (
                  <Link
                    key={o.id}
                    href={`/orders/${o.id}`}
                    className="py-2.5 flex items-center justify-between gap-2 text-xs hover:bg-[#F7F6F2] px-1 -mx-1"
                  >
                    <div className="min-w-0">
                      <p className="font-mono font-semibold text-[#0E0F12]">{o.orderNumber}</p>
                      <p className="text-[11px] text-[#575A63] truncate">
                        {o.customerName} · {o.city}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="font-mono tabular-nums">{formatPKR(o.totalPaisa)}</span>
                      <StatusPill value={o.fulfillmentStatus} />
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </div>
        </section>
      </div>
    </AdminShell>
  );
}

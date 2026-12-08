'use client';

import React, { Suspense, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowUpDown, Download, History, Sliders } from 'lucide-react';
import { useAdminAuth } from '@/components/AdminAuthProvider';
import { AdminShell } from '@/components/AdminShell';
import type { AdminVariant, PaginationMeta, StockMovementRow } from '@/components/AdminTypes';
import { DataTable, type DataTableColumn } from '@/components/ui/DataTable';
import { Dialog } from '@/components/ui/Dialog';
import { Drawer } from '@/components/ui/Drawer';
import { FormField, inputBaseClass } from '@/components/ui/FormField';
import { Select } from '@/components/ui/Select';
import { StatusPill } from '@/components/ui/StatusPill';
import { adminDownloadCsv } from '@/lib/adminApi';

const REASONS = ['RESTOCK', 'CORRECTION', 'DAMAGED', 'RETURN', 'RESERVE'] as const;

function InventoryContent() {
  const { apiFetch, token, can, notify } = useAdminAuth();
  const router = useRouter();
  const searchParams = useSearchParams();
  const canAdjust = can('inventory:write');

  const q = searchParams.get('q') || '';
  const stockState = searchParams.get('stockState') || 'all';
  const sortKey = searchParams.get('sort') || 'stock';
  const sortOrder = (searchParams.get('order') === 'desc' ? 'desc' : 'asc') as 'asc' | 'desc';
  const page = Math.max(1, Number(searchParams.get('page') || 1));

  const [searchDraft, setSearchDraft] = useState(q);
  const [variants, setVariants] = useState<AdminVariant[]>([]);
  const [pagination, setPagination] = useState<PaginationMeta>({
    page: 1,
    limit: 25,
    total: 0,
    totalPages: 1,
  });
  const [loading, setLoading] = useState(true);

  // Stock adjustment modal
  const [adjustTarget, setAdjustTarget] = useState<AdminVariant | null>(null);
  const [delta, setDelta] = useState<number>(5);
  const [reason, setReason] = useState<(typeof REASONS)[number]>('RESTOCK');
  const [note, setNote] = useState('');
  const [adjustBusy, setAdjustBusy] = useState(false);

  // Threshold modal
  const [thresholdTarget, setThresholdTarget] = useState<AdminVariant | null>(null);
  const [thresholdVal, setThresholdVal] = useState<number>(4);
  const [thresholdBusy, setThresholdBusy] = useState(false);

  // Movement history drawer
  const [historyTarget, setHistoryTarget] = useState<AdminVariant | null>(null);
  const [movements, setMovements] = useState<StockMovementRow[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);

  const updateParams = useCallback(
    (patch: Record<string, string | null>) => {
      const next = new URLSearchParams(searchParams.toString());
      for (const [k, v] of Object.entries(patch)) {
        if (!v) next.delete(k);
        else next.set(k, v);
      }
      if (!('page' in patch)) next.set('page', '1');
      const qs = next.toString();
      router.replace(qs ? `/inventory?${qs}` : '/inventory');
    },
    [searchParams, router]
  );

  useEffect(() => {
    setSearchDraft(q);
  }, [q]);

  const loadInventory = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (q) qs.set('q', q);
      if (stockState && stockState !== 'all') qs.set('stockState', stockState);
      qs.set('sort', sortKey);
      qs.set('order', sortOrder);
      qs.set('page', String(page));
      qs.set('limit', '25');
      const res = await apiFetch<{ variants: AdminVariant[]; pagination: PaginationMeta }>(
        `/admin/inventory?${qs.toString()}`
      );
      setVariants(res.variants || []);
      setPagination(res.pagination);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to load inventory', 'error');
    } finally {
      setLoading(false);
    }
  }, [token, q, stockState, sortKey, sortOrder, page, apiFetch, notify]);

  useEffect(() => {
    void loadInventory();
  }, [loadInventory]);

  const openHistory = async (variant: AdminVariant) => {
    setHistoryTarget(variant);
    setHistoryLoading(true);
    try {
      const res = await apiFetch<{ movements: StockMovementRow[] }>(
        `/admin/inventory/movements?variantId=${encodeURIComponent(variant.id)}&limit=50`
      );
      setMovements(res.movements || []);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to load movement history', 'error');
      setMovements([]);
    } finally {
      setHistoryLoading(false);
    }
  };

  const submitAdjustment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjustTarget || !canAdjust) return;
    if (!Number.isInteger(delta) || delta === 0) {
      notify('Enter a non-zero integer delta.', 'error');
      return;
    }
    if (adjustTarget.stock + delta < 0) {
      notify('Negative stock is blocked. Reduce negative delta.', 'error');
      return;
    }
    setAdjustBusy(true);
    try {
      await apiFetch('/admin/inventory/adjust', {
        method: 'POST',
        body: JSON.stringify({
          variantId: adjustTarget.id,
          delta,
          reason,
          note: note.trim(),
        }),
      });
      notify(`Adjusted ${adjustTarget.sku} (${delta > 0 ? `+${delta}` : delta})`, 'success');
      setAdjustTarget(null);
      setNote('');
      await loadInventory();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Adjustment failed', 'error');
    } finally {
      setAdjustBusy(false);
    }
  };

  const submitThreshold = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!thresholdTarget || !canAdjust) return;
    setThresholdBusy(true);
    try {
      await apiFetch(`/admin/inventory/${thresholdTarget.id}/threshold`, {
        method: 'PATCH',
        body: JSON.stringify({ lowStockThreshold: Math.max(0, Math.round(thresholdVal)) }),
      });
      notify(`Updated low-stock alert threshold for ${thresholdTarget.sku}`, 'success');
      setThresholdTarget(null);
      await loadInventory();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Threshold update failed', 'error');
    } finally {
      setThresholdBusy(false);
    }
  };

  const columns: DataTableColumn<AdminVariant>[] = [
    {
      key: 'sku',
      header: 'SKU',
      sortable: true,
      hideable: false,
      render: (v) => <span className="font-mono font-semibold text-[#0E0F12]">{v.sku}</span>,
    },
    {
      key: 'title',
      header: 'Silhouette & Variant',
      sortable: true,
      render: (v) => (
        <div>
          {v.productId ? (
            <Link href={`/products/${v.productId}`} className="font-semibold hover:underline">
              {v.productTitle}
            </Link>
          ) : (
            <span className="font-semibold">{v.productTitle}</span>
          )}
          <div className="flex items-center gap-2 text-[11px] text-[#575A63] mt-0.5">
            <span
              className="w-2.5 h-2.5 border border-[#0E0F12]/20 shrink-0"
              style={{ backgroundColor: v.colorHex }}
              aria-hidden="true"
            />
            <span>
              {v.colorName} · EU {v.sizeEu}
            </span>
          </div>
        </div>
      ),
    },
    {
      key: 'stock',
      header: 'Stock',
      sortable: true,
      align: 'right',
      render: (v) => (
        <span
          className={`font-mono font-bold text-sm ${
            v.stock === 0
              ? 'text-[#B53816]'
              : v.stock <= v.lowStockThreshold
                ? 'text-[#A16207]'
                : 'text-[#0E0F12]'
          }`}
        >
          {v.stock}
        </span>
      ),
    },
    {
      key: 'threshold',
      header: 'Alert Threshold',
      align: 'right',
      render: (v) => <span className="font-mono text-[#575A63]">{v.lowStockThreshold}</span>,
    },
    {
      key: 'health',
      header: 'Health',
      render: (v) => (
        <StatusPill
          value={
            v.stock === 0
              ? 'OUT_OF_STOCK'
              : v.stock <= v.lowStockThreshold
                ? 'LOW_STOCK'
                : 'IN_STOCK'
          }
        />
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      hideable: false,
      render: (v) => (
        <div className="inline-flex items-center gap-1.5">
          <button
            type="button"
            disabled={!canAdjust}
            onClick={() => {
              setAdjustTarget(v);
              setDelta(5);
              setReason('RESTOCK');
              setNote('');
            }}
            className="min-h-8 px-2.5 bg-[#0E0F12] text-white text-[11px] font-semibold inline-flex items-center gap-1 hover:bg-[#23262E] disabled:opacity-40"
          >
            <ArrowUpDown className="w-3 h-3" aria-hidden="true" />
            <span>Adjust</span>
          </button>
          <button
            type="button"
            disabled={!canAdjust}
            onClick={() => {
              setThresholdTarget(v);
              setThresholdVal(v.lowStockThreshold);
            }}
            aria-label={`Edit threshold for ${v.sku}`}
            title="Edit low-stock threshold"
            className="min-h-8 px-2 border border-[#E2DFD7] bg-white text-[11px] inline-flex items-center hover:bg-[#ECEAE4] disabled:opacity-40"
          >
            <Sliders className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => void openHistory(v)}
            aria-label={`View stock movements for ${v.sku}`}
            title="Movement ledger"
            className="min-h-8 px-2 border border-[#E2DFD7] bg-white text-[11px] inline-flex items-center hover:bg-[#ECEAE4]"
          >
            <History className="w-3.5 h-3.5" />
          </button>
        </div>
      ),
    },
  ];

  return (
    <AdminShell
      breadcrumbs={[{ label: 'Dashboard', href: '/' }, { label: 'Inventory' }]}
      requiredPermission="products:read"
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-display text-xl sm:text-2xl font-bold text-[#0E0F12]">
              SKU Inventory Ledger
            </h1>
            <p className="text-xs text-[#575A63]">
              Atomic stock adjustments with negative-balance protection, threshold tuning, and full movement audit history.
            </p>
          </div>
          <button
            type="button"
            onClick={() =>
              void adminDownloadCsv('/admin/inventory/export/csv', 'trak-inventory.csv', token)
            }
            className="min-h-10 px-3 bg-white border border-[#E2DFD7] text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-[#ECEAE4]"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Export Inventory CSV</span>
          </button>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            updateParams({ q: searchDraft.trim() || null });
          }}
          className="bg-white border border-[#E2DFD7] p-3 grid grid-cols-1 sm:grid-cols-4 gap-2.5"
        >
          <input
            type="search"
            value={searchDraft}
            onChange={(e) => setSearchDraft(e.target.value)}
            placeholder="Search SKU, product title, or color..."
            aria-label="Search inventory SKUs"
            className="sm:col-span-2 min-h-10 px-3 text-xs border border-[#E2DFD7] focus:outline-none focus:border-[#0E0F12]"
          />
          <Select
            aria-label="Filter by stock state"
            value={stockState}
            onChange={(e) => updateParams({ stockState: e.target.value })}
            options={[
              { value: 'all', label: 'All variants' },
              { value: 'low', label: 'Low Stock Only' },
              { value: 'out', label: 'Out of Stock Only' },
              { value: 'healthy', label: 'Healthy Stock' },
            ]}
          />
          <button
            type="submit"
            className="min-h-10 px-4 bg-[#0E0F12] text-white text-xs font-semibold hover:bg-[#23262E]"
          >
            Apply Filter
          </button>
        </form>

        <DataTable
          columns={columns}
          rows={variants}
          rowKey={(v) => v.id}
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
              {pagination.total} SKU variants tracked
            </span>
          }
        />

        {/* Stock Adjustment Dialog */}
        <Dialog
          open={Boolean(adjustTarget)}
          onClose={() => setAdjustTarget(null)}
          title={`Adjust Stock — ${adjustTarget?.sku || ''}`}
          subtitle={`${adjustTarget?.productTitle || ''} · Current on-hand: ${adjustTarget?.stock ?? 0}`}
          size="sm"
        >
          {adjustTarget && (
            <form onSubmit={submitAdjustment} className="space-y-4">
              <FormField
                id="adj-delta"
                label="Quantity Delta (positive or negative integer)"
                required
                hint={`Projected new balance: ${adjustTarget.stock + (Number.isFinite(delta) ? delta : 0)}`}
              >
                <input
                  id="adj-delta"
                  type="number"
                  step={1}
                  value={delta}
                  onChange={(e) => setDelta(parseInt(e.target.value || '0', 10))}
                  className={`${inputBaseClass} font-mono`}
                />
              </FormField>

              <FormField id="adj-reason" label="Movement Reason" required>
                <Select
                  id="adj-reason"
                  value={reason}
                  onChange={(e) => setReason(e.target.value as (typeof REASONS)[number])}
                  options={REASONS.map((r) => ({ value: r, label: r }))}
                />
              </FormField>

              <FormField id="adj-note" label="Audit Note">
                <input
                  id="adj-note"
                  type="text"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="e.g. Restock shipment Karachi Studio #42"
                  className={inputBaseClass}
                />
              </FormField>

              <div className="flex justify-end gap-2 pt-2 border-t border-[#ECEAE4]">
                <button
                  type="button"
                  onClick={() => setAdjustTarget(null)}
                  className="min-h-10 px-4 border border-[#E2DFD7] text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={adjustBusy}
                  className="min-h-10 px-4 bg-[#0E0F12] text-white text-xs font-semibold hover:bg-[#23262E] disabled:opacity-40"
                >
                  {adjustBusy ? 'Recording...' : 'Commit Stock Adjustment'}
                </button>
              </div>
            </form>
          )}
        </Dialog>

        {/* Threshold Dialog */}
        <Dialog
          open={Boolean(thresholdTarget)}
          onClose={() => setThresholdTarget(null)}
          title={`Alert Threshold — ${thresholdTarget?.sku || ''}`}
          size="sm"
        >
          {thresholdTarget && (
            <form onSubmit={submitThreshold} className="space-y-4">
              <FormField
                id="thresh-val"
                label="Low-Stock Alert Threshold"
                required
                hint="Variant appears in Low-Stock Watchlist when stock is at or below this count."
              >
                <input
                  id="thresh-val"
                  type="number"
                  min={0}
                  max={500}
                  value={thresholdVal}
                  onChange={(e) => setThresholdVal(Number(e.target.value))}
                  className={`${inputBaseClass} font-mono`}
                />
              </FormField>
              <div className="flex justify-end gap-2 pt-2 border-t border-[#ECEAE4]">
                <button
                  type="button"
                  onClick={() => setThresholdTarget(null)}
                  className="min-h-10 px-4 border border-[#E2DFD7] text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={thresholdBusy}
                  className="min-h-10 px-4 bg-[#0E0F12] text-white text-xs font-semibold"
                >
                  {thresholdBusy ? 'Saving...' : 'Update Threshold'}
                </button>
              </div>
            </form>
          )}
        </Dialog>

        {/* Movement History Drawer */}
        <Drawer
          open={Boolean(historyTarget)}
          onClose={() => setHistoryTarget(null)}
          title={`Stock Movement History — ${historyTarget?.sku || ''}`}
          subtitle={historyTarget?.productTitle}
        >
          {historyLoading ? (
            <p className="text-xs font-mono text-[#575A63]">Loading SKU ledger...</p>
          ) : movements.length === 0 ? (
            <p className="text-xs text-[#575A63]">No recorded movements for this variant.</p>
          ) : (
            <div className="divide-y divide-[#ECEAE4] border border-[#E2DFD7]">
              {movements.map((m) => (
                <div key={m.id} className="p-3 text-xs space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-bold text-[#0E0F12]">
                      {m.delta > 0 ? `+${m.delta}` : m.delta} units ({m.reason})
                    </span>
                    <span className="font-mono text-[11px] text-[#575A63]">
                      {m.previousStock} → <strong>{m.newStock}</strong>
                    </span>
                  </div>
                  {m.note && <p className="text-[#0E0F12]">{m.note}</p>}
                  <p className="font-mono text-[10px] text-[#575A63]">
                    {m.actorEmail} · {new Date(m.createdAt).toLocaleString()}
                  </p>
                </div>
              ))}
            </div>
          )}
        </Drawer>
      </div>
    </AdminShell>
  );
}

export default function AdminInventoryPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-[#F7F6F2] text-xs font-mono text-[#575A63]">
          Loading inventory...
        </div>
      }
    >
      <InventoryContent />
    </Suspense>
  );
}

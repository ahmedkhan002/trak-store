'use client';

import React, { Suspense, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Download, Plus, Upload } from 'lucide-react';
import { formatPKR, STORE_CATEGORIES } from '@trak/shared';
import { useAdminAuth } from '@/components/AdminAuthProvider';
import { AdminShell } from '@/components/AdminShell';
import type { AdminCollection, AdminProduct, PaginationMeta } from '@/components/AdminTypes';
import { DataTable, type DataTableColumn } from '@/components/ui/DataTable';
import { Dialog } from '@/components/ui/Dialog';
import { Select } from '@/components/ui/Select';
import { StatusPill } from '@/components/ui/StatusPill';
import { adminDownloadCsv } from '@/lib/adminApi';

interface DryRunPreviewRow {
  row: number;
  slug: string;
  title: string;
  category: string;
  collectionSlug: string;
  pricePkr: number;
  status: string;
  action: 'UPDATE' | 'SKIP_UNKNOWN' | 'ERROR';
  error?: string;
}

interface DryRunResult {
  ok: boolean;
  dryRun: boolean;
  summary?: { totalRows: number; validRows: number; errorRows: number };
  rows?: DryRunPreviewRow[];
  errors?: Array<{ row: number; slug: string; message: string }>;
  updated?: number;
}

const SAMPLE_CSV = `slug,title,category,collectionSlug,pricePkr,status
trak-karachi-apex-high,TRAK Apex 01 — Crimson Basalt,limited-drops,monolith-drops,24500,PUBLISHED`;

function ProductsListContent() {
  const { apiFetch, token, can, isDemoAdmin, notify } = useAdminAuth();
  const router = useRouter();
  const searchParams = useSearchParams();
  const canWrite = can('products:write');

  const q = searchParams.get('q') || '';
  const status = searchParams.get('status') || '';
  const category = searchParams.get('category') || '';
  const collection = searchParams.get('collection') || '';
  const stockState = searchParams.get('stockState') || '';
  const sortKey = searchParams.get('sort') || 'newest';
  const sortOrder = (searchParams.get('order') === 'asc' ? 'asc' : 'desc') as 'asc' | 'desc';
  const page = Math.max(1, Number(searchParams.get('page') || 1));

  const [searchDraft, setSearchDraft] = useState(q);
  const [products, setProducts] = useState<AdminProduct[]>([]);
  const [collections, setCollections] = useState<AdminCollection[]>([]);
  const [pagination, setPagination] = useState<PaginationMeta>({
    page: 1,
    limit: 12,
    total: 0,
    totalPages: 1,
  });
  const [loading, setLoading] = useState(true);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [assignCollectionSlug, setAssignCollectionSlug] = useState('kinetic-asphalt');

  // CSV Import dialog
  const [importOpen, setImportOpen] = useState(false);
  const [csvText, setCsvText] = useState(SAMPLE_CSV);
  const [dryRunResult, setDryRunResult] = useState<DryRunResult | null>(null);
  const [importBusy, setImportBusy] = useState(false);

  const updateParams = useCallback(
    (patch: Record<string, string | null>) => {
      const next = new URLSearchParams(searchParams.toString());
      for (const [k, v] of Object.entries(patch)) {
        if (!v) next.delete(k);
        else next.set(k, v);
      }
      if (!('page' in patch)) next.set('page', '1');
      const qs = next.toString();
      router.replace(qs ? `/products?${qs}` : '/products');
    },
    [searchParams, router]
  );

  useEffect(() => {
    setSearchDraft(q);
  }, [q]);

  const loadProducts = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (q) qs.set('q', q);
      if (status) qs.set('status', status);
      if (category) qs.set('category', category);
      if (collection) qs.set('collection', collection);
      if (stockState) qs.set('stockState', stockState);
      qs.set('sort', sortKey);
      qs.set('order', sortOrder);
      qs.set('page', String(page));
      qs.set('limit', '12');

      const res = await apiFetch<{ products: AdminProduct[]; pagination: PaginationMeta }>(
        `/admin/products?${qs.toString()}`
      );
      setProducts(res.products || []);
      setPagination(res.pagination);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to load products', 'error');
    } finally {
      setLoading(false);
    }
  }, [token, q, status, category, collection, stockState, sortKey, sortOrder, page, apiFetch, notify]);

  useEffect(() => {
    void loadProducts();
  }, [loadProducts]);

  useEffect(() => {
    if (!token) return;
    apiFetch<{ collections: AdminCollection[] }>('/admin/collections')
      .then((res) => setCollections(res.collections || []))
      .catch(() => undefined);
  }, [token, apiFetch]);

  const handleBulk = async (action: 'PUBLISH' | 'UNPUBLISH' | 'ARCHIVE' | 'ASSIGN_COLLECTION') => {
    if (selectedIds.length === 0 || !canWrite) return;
    setBulkBusy(true);
    try {
      const res = await apiFetch<{ modifiedCount: number }>('/admin/products/bulk', {
        method: 'POST',
        body: JSON.stringify({
          ids: selectedIds,
          action,
          ...(action === 'ASSIGN_COLLECTION' ? { collectionSlug: assignCollectionSlug } : {}),
        }),
      });
      notify(`Updated ${res.modifiedCount} selected products (${action})`, 'success');
      setSelectedIds([]);
      await loadProducts();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Bulk action failed', 'error');
    } finally {
      setBulkBusy(false);
    }
  };

  const handleExportCsv = async () => {
    try {
      const qs = new URLSearchParams();
      if (q) qs.set('q', q);
      if (status) qs.set('status', status);
      if (category) qs.set('category', category);
      if (collection) qs.set('collection', collection);
      if (stockState) qs.set('stockState', stockState);
      await adminDownloadCsv(
        `/admin/products/export/csv${qs.toString() ? `?${qs.toString()}` : ''}`,
        'trak-products.csv',
        token
      );
      notify('Exported filtered catalog CSV.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'CSV export failed', 'error');
    }
  };

  const runCsvImport = async (dryRun: boolean) => {
    setImportBusy(true);
    try {
      const res = await apiFetch<DryRunResult>('/admin/products/import/csv', {
        method: 'POST',
        body: JSON.stringify({ csv: csvText, dryRun }),
      });
      setDryRunResult(res);
      if (!dryRun) {
        notify(`CSV import updated ${res.updated || 0} products.`, 'success');
        setImportOpen(false);
        setDryRunResult(null);
        await loadProducts();
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : 'CSV import failed', 'error');
    } finally {
      setImportBusy(false);
    }
  };

  const columns: DataTableColumn<AdminProduct>[] = [
    {
      key: 'title',
      header: 'Product',
      sortable: true,
      hideable: false,
      render: (p) => (
        <div className="flex items-center gap-3 min-w-[210px]">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={p.images[0] || '/images/products/p88-0.jpg'}
            alt={p.title}
            className="w-10 h-10 object-cover border border-[#E2DFD7] bg-[#F7F6F2] shrink-0"
          />
          <div className="min-w-0">
            <Link
              href={`/products/${p.id}`}
              className="font-semibold text-[#0E0F12] hover:underline block truncate max-w-[240px]"
            >
              {p.title}
            </Link>
            <span className="font-mono text-[11px] text-[#575A63] block truncate max-w-[240px]">
              /{p.slug}
            </span>
          </div>
        </div>
      ),
    },
    {
      key: 'category',
      header: 'Category',
      render: (p) => <span className="font-mono text-[11px]">{p.category}</span>,
    },
    {
      key: 'collectionSlug',
      header: 'Collection',
      render: (p) => <span className="font-mono text-[11px] text-[#575A63]">{p.collectionSlug}</span>,
    },
    {
      key: 'price',
      header: 'Price',
      sortable: true,
      align: 'right',
      render: (p) => <span className="font-mono font-semibold">{formatPKR(p.pricePaisa)}</span>,
    },
    {
      key: 'stock',
      header: 'Stock',
      sortable: true,
      align: 'right',
      render: (p) => (
        <span
          className={`font-mono font-semibold ${
            p.totalStock === 0 ? 'text-[#B53816]' : p.hasLowStock ? 'text-[#A16207]' : 'text-[#0E0F12]'
          }`}
        >
          {p.totalStock}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (p) => <StatusPill value={p.status} />,
    },
    {
      key: 'actions',
      header: 'Action',
      align: 'right',
      hideable: false,
      render: (p) => (
        <Link
          href={`/products/${p.id}`}
          className="min-h-8 px-2.5 border border-[#E2DFD7] bg-white text-[11px] font-semibold inline-flex items-center hover:bg-[#ECEAE4]"
        >
          Edit
        </Link>
      ),
    },
  ];

  return (
    <AdminShell
      breadcrumbs={[{ label: 'Dashboard', href: '/' }, { label: 'Products & SEO' }]}
      requiredPermission="products:read"
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-display text-xl sm:text-2xl font-bold text-[#0E0F12]">
              Products & Exhibition Catalog
            </h1>
            <p className="text-xs text-[#575A63]">
              Create, filter, bulk publish, and manage CSV/SEO metadata synced live to the storefront.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void handleExportCsv()}
              className="min-h-10 px-3 bg-white border border-[#E2DFD7] text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-[#ECEAE4]"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Export CSV</span>
            </button>
            <button
              type="button"
              disabled={!canWrite}
              onClick={() => {
                setDryRunResult(null);
                setImportOpen(true);
              }}
              className="min-h-10 px-3 bg-white border border-[#E2DFD7] text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-[#ECEAE4] disabled:opacity-40"
            >
              <Upload className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Import CSV</span>
            </button>
            {canWrite && (
              <Link
                href="/products/new"
                className="min-h-10 px-4 bg-[#0E0F12] text-white text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-[#23262E]"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>New Product</span>
              </Link>
            )}
          </div>
        </div>

        {/* Filter Bar */}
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
            placeholder="Search title, slug, or tag..."
            aria-label="Search products"
            className="lg:col-span-2 min-h-10 px-3 text-xs border border-[#E2DFD7] focus:outline-none focus:border-[#0E0F12]"
          />
          <Select
            aria-label="Filter by status"
            value={status}
            onChange={(e) => updateParams({ status: e.target.value || null })}
            options={[
              { value: '', label: 'All statuses' },
              { value: 'PUBLISHED', label: 'Published' },
              { value: 'DRAFT', label: 'Draft' },
              { value: 'ARCHIVED', label: 'Archived' },
            ]}
          />
          <Select
            aria-label="Filter by category"
            value={category}
            onChange={(e) => updateParams({ category: e.target.value || null })}
            options={[
              { value: '', label: 'All categories' },
              ...STORE_CATEGORIES.map((c) => ({ value: c, label: c })),
            ]}
          />
          <Select
            aria-label="Filter by stock state"
            value={stockState}
            onChange={(e) => updateParams({ stockState: e.target.value || null })}
            options={[
              { value: '', label: 'All stock states' },
              { value: 'in_stock', label: 'In Stock' },
              { value: 'low_stock', label: 'Low Stock' },
              { value: 'out_of_stock', label: 'Out of Stock' },
            ]}
          />
          <div className="flex gap-2">
            <button
              type="submit"
              className="flex-1 min-h-10 px-3 bg-[#0E0F12] text-white text-xs font-semibold hover:bg-[#23262E]"
            >
              Filter
            </button>
            {(q || status || category || collection || stockState) && (
              <button
                type="button"
                onClick={() => router.replace('/products')}
                className="min-h-10 px-3 border border-[#E2DFD7] text-xs font-medium hover:bg-[#F7F6F2]"
              >
                Reset
              </button>
            )}
          </div>
        </form>

        {/* Bulk Selection Toolbar */}
        {selectedIds.length > 0 && canWrite && (
          <div className="bg-[#0E0F12] text-white px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs">
            <span className="font-mono">
              <strong>{selectedIds.length}</strong> selected
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={bulkBusy}
                onClick={() => void handleBulk('PUBLISH')}
                className="min-h-9 px-3 bg-[#C8F000] text-[#0E0F12] font-semibold"
              >
                Publish
              </button>
              <button
                type="button"
                disabled={bulkBusy}
                onClick={() => void handleBulk('UNPUBLISH')}
                className="min-h-9 px-3 border border-white/25 hover:bg-white/10"
              >
                Set Draft
              </button>
              <div className="flex items-center gap-1">
                <select
                  aria-label="Collection for bulk assignment"
                  value={assignCollectionSlug}
                  onChange={(e) => setAssignCollectionSlug(e.target.value)}
                  className="min-h-9 px-2 bg-[#1B1D23] border border-white/25 text-white text-xs"
                >
                  {(collections.length
                    ? collections
                    : [{ slug: 'kinetic-asphalt', title: 'Kinetic Asphalt' }]
                  ).map((c) => (
                    <option key={c.slug} value={c.slug}>
                      {c.title}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={bulkBusy}
                  onClick={() => void handleBulk('ASSIGN_COLLECTION')}
                  className="min-h-9 px-3 border border-white/25 hover:bg-white/10"
                >
                  Assign
                </button>
              </div>
              <button
                type="button"
                disabled={bulkBusy || isDemoAdmin}
                title={
                  isDemoAdmin
                    ? 'Bulk archive is disabled for DEMO_ADMIN'
                    : 'Archive selected products'
                }
                onClick={() => void handleBulk('ARCHIVE')}
                className="min-h-9 px-3 bg-[#B53816] text-white font-semibold disabled:opacity-45 disabled:cursor-not-allowed"
              >
                {isDemoAdmin ? 'Archive (Demo Disabled)' : 'Archive'}
              </button>
            </div>
          </div>
        )}

        <DataTable
          columns={columns}
          rows={products}
          rowKey={(p) => p.id}
          loading={loading}
          selectable={canWrite}
          selectedIds={selectedIds}
          onSelectionChange={setSelectedIds}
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
              {pagination.total} catalog entries
            </span>
          }
          emptyAction={
            canWrite ? (
              <Link
                href="/products/new"
                className="min-h-10 px-4 bg-[#0E0F12] text-white text-xs font-semibold inline-flex items-center"
              >
                Create First Product
              </Link>
            ) : undefined
          }
        />

        {/* CSV Import Dry-Run & Commit Dialog */}
        <Dialog
          open={importOpen}
          onClose={() => setImportOpen(false)}
          title="Import Product Updates via CSV"
          subtitle="Run a dry-run validation preview first to catch formatting, category, or slug issues before writing."
          size="xl"
        >
          <div className="space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="csv-import-textarea" className="block text-xs font-semibold text-[#0E0F12]">
                CSV Payload (header: slug,title,category,collectionSlug,pricePkr,status)
              </label>
              <textarea
                id="csv-import-textarea"
                rows={5}
                value={csvText}
                onChange={(e) => {
                  setCsvText(e.target.value);
                  setDryRunResult(null);
                }}
                className="w-full p-3 font-mono text-xs border border-[#E2DFD7] focus:outline-none focus:border-[#0E0F12]"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={importBusy || !csvText.trim()}
                onClick={() => void runCsvImport(true)}
                className="min-h-10 px-4 border border-[#0E0F12] bg-white text-xs font-semibold hover:bg-[#F7F6F2] disabled:opacity-40"
              >
                {importBusy ? 'Validating...' : 'Validate Dry-Run'}
              </button>
              <button
                type="button"
                disabled={importBusy || !dryRunResult || (dryRunResult.summary?.validRows || 0) === 0}
                onClick={() => void runCsvImport(false)}
                className="min-h-10 px-4 bg-[#0E0F12] text-white text-xs font-semibold hover:bg-[#23262E] disabled:opacity-40"
              >
                Commit Valid Rows ({dryRunResult?.summary?.validRows || 0})
              </button>
            </div>

            {dryRunResult?.summary && (
              <div className="space-y-3 border-t border-[#ECEAE4] pt-3">
                <div className="flex flex-wrap gap-3 text-xs font-mono">
                  <span className="px-2 py-1 bg-[#F7F6F2] border border-[#E2DFD7]">
                    Total: {dryRunResult.summary.totalRows}
                  </span>
                  <span className="px-2 py-1 bg-[#ECFDF5] border border-[#A7F3D0] text-[#14532D]">
                    Valid: {dryRunResult.summary.validRows}
                  </span>
                  <span className="px-2 py-1 bg-[#FEF2F2] border border-[#FECACA] text-[#991B1B]">
                    Errors: {dryRunResult.summary.errorRows}
                  </span>
                </div>

                {dryRunResult.rows && dryRunResult.rows.length > 0 && (
                  <div className="overflow-x-auto border border-[#E2DFD7] max-h-64">
                    <table className="w-full text-xs text-left">
                      <thead className="bg-[#ECEAE4] text-[#575A63]">
                        <tr>
                          <th className="py-2 px-3">Row</th>
                          <th className="py-2 px-3">Slug</th>
                          <th className="py-2 px-3">Title</th>
                          <th className="py-2 px-3">Price (PKR)</th>
                          <th className="py-2 px-3">Result</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#ECEAE4]">
                        {dryRunResult.rows.map((r) => (
                          <tr key={r.row}>
                            <td className="py-2 px-3 font-mono">{r.row}</td>
                            <td className="py-2 px-3 font-mono">{r.slug}</td>
                            <td className="py-2 px-3">{r.title}</td>
                            <td className="py-2 px-3 font-mono">{r.pricePkr}</td>
                            <td className="py-2 px-3">
                              {r.action === 'UPDATE' ? (
                                <StatusPill value="ACTIVE" label="READY" />
                              ) : (
                                <span className="text-[#B53816] font-medium">{r.error || r.action}</span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}
          </div>
        </Dialog>
      </div>
    </AdminShell>
  );
}

export default function AdminProductsPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-[#F7F6F2] text-xs font-mono text-[#575A63]">
          Loading catalog...
        </div>
      }
    >
      <ProductsListContent />
    </Suspense>
  );
}

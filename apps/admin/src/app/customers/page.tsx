'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { UserCheck } from 'lucide-react';
import { formatPKR } from '@trak/shared';
import { useAdminAuth } from '@/components/AdminAuthProvider';
import { AdminShell } from '@/components/AdminShell';
import type { AdminCustomer, AdminOrder, PaginationMeta } from '@/components/AdminTypes';
import { DataTable, type DataTableColumn } from '@/components/ui/DataTable';
import { Drawer } from '@/components/ui/Drawer';
import { StatusPill } from '@/components/ui/StatusPill';

interface CustomerDetailResponse {
  customer: AdminCustomer;
  orders: AdminOrder[];
  stats: {
    orderCount: number;
    totalSpentPaisa: number;
    lastOrderAt: string | null;
  };
}

export default function AdminCustomersPage() {
  const { apiFetch, token, can, isDemoAdmin, notify } = useAdminAuth();
  const canWriteNotes = can('customers:write');

  const [q, setQ] = useState('');
  const [searchApplied, setSearchApplied] = useState('');
  const [page, setPage] = useState(1);
  const [customers, setCustomers] = useState<AdminCustomer[]>([]);
  const [pagination, setPagination] = useState<PaginationMeta>({
    page: 1,
    limit: 25,
    total: 0,
    totalPages: 1,
  });
  const [loading, setLoading] = useState(true);

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detail, setDetail] = useState<CustomerDetailResponse | null>(null);
  const [noteInput, setNoteInput] = useState('');
  const [noteBusy, setNoteBusy] = useState(false);

  const loadCustomers = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try {
      const qs = new URLSearchParams({
        page: String(page),
        limit: '25',
      });
      if (searchApplied) qs.set('q', searchApplied);
      const res = await apiFetch<{ customers: AdminCustomer[]; pagination: PaginationMeta }>(
        `/admin/customers?${qs.toString()}`
      );
      setCustomers(res.customers || []);
      setPagination(res.pagination);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to load customers', 'error');
    } finally {
      setLoading(false);
    }
  }, [token, page, searchApplied, apiFetch, notify]);

  useEffect(() => {
    void loadCustomers();
  }, [loadCustomers]);

  const openCustomerDrawer = async (customerId: string) => {
    setDrawerOpen(true);
    setDetailLoading(true);
    setNoteInput('');
    try {
      const res = await apiFetch<CustomerDetailResponse>(`/admin/customers/${customerId}`);
      setDetail(res);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to load customer details', 'error');
      setDrawerOpen(false);
    } finally {
      setDetailLoading(false);
    }
  };

  const addNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detail || !noteInput.trim() || !canWriteNotes) return;
    setNoteBusy(true);
    try {
      const res = await apiFetch<{ notes: string[] }>(
        `/admin/customers/${detail.customer.id}/notes`,
        {
          method: 'POST',
          body: JSON.stringify({ note: noteInput.trim() }),
        }
      );
      setDetail({
        ...detail,
        customer: { ...detail.customer, notes: res.notes },
      });
      setNoteInput('');
      notify('Added internal CRM note.', 'success');
      void loadCustomers();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to add note', 'error');
    } finally {
      setNoteBusy(false);
    }
  };

  const columns: DataTableColumn<AdminCustomer>[] = [
    {
      key: 'name',
      header: 'Customer',
      hideable: false,
      render: (c) => (
        <div>
          <button
            type="button"
            onClick={() => void openCustomerDrawer(c.id)}
            className="font-semibold text-[#0E0F12] hover:underline text-left"
          >
            {c.name}
          </button>
          <p className="font-mono text-[11px] text-[#575A63]">{c.email}</p>
        </div>
      ),
    },
    {
      key: 'phone',
      header: 'Phone',
      render: (c) => <span className="font-mono text-[11px]">{c.phone || '—'}</span>,
    },
    {
      key: 'orderCount',
      header: 'Orders',
      align: 'right',
      render: (c) => <span className="font-mono font-semibold">{c.orderCount}</span>,
    },
    {
      key: 'totalSpentPaisa',
      header: 'Lifetime Spend',
      align: 'right',
      render: (c) => (
        <span className="font-mono font-semibold text-[#0E0F12]">
          {formatPKR(c.totalSpentPaisa)}
        </span>
      ),
    },
    {
      key: 'notesCount',
      header: 'Notes',
      align: 'center',
      render: (c) => (
        <span className="font-mono text-[11px] px-2 py-0.5 bg-[#ECEAE4] border border-[#D5D1C7]">
          {c.notes?.length || 0}
        </span>
      ),
    },
    {
      key: 'actions',
      header: 'Profile',
      align: 'right',
      hideable: false,
      render: (c) => (
        <button
          type="button"
          onClick={() => void openCustomerDrawer(c.id)}
          className="min-h-8 px-2.5 border border-[#E2DFD7] bg-white text-[11px] font-semibold hover:bg-[#ECEAE4]"
        >
          Inspect
        </button>
      ),
    },
  ];

  return (
    <AdminShell
      breadcrumbs={[{ label: 'Dashboard', href: '/' }, { label: 'Customers' }]}
      requiredPermission="customers:read"
    >
      <div className="space-y-4">
        <div>
          <h1 className="font-display text-xl sm:text-2xl font-bold text-[#0E0F12]">
            Customer Directory & CRM
          </h1>
          <p className="text-xs text-[#575A63]">
            Review verified customer order history, saved Pakistan delivery addresses, lifetime spend, and support notes.
          </p>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            setPage(1);
            setSearchApplied(q.trim());
          }}
          className="bg-white border border-[#E2DFD7] p-3 flex flex-wrap gap-2.5"
        >
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search by customer name, email, or +92 phone..."
            aria-label="Search customers"
            className="flex-1 min-w-[240px] min-h-10 px-3 text-xs border border-[#E2DFD7] focus:outline-none focus:border-[#0E0F12]"
          />
          <button
            type="submit"
            className="min-h-10 px-4 bg-[#0E0F12] text-white text-xs font-semibold hover:bg-[#23262E]"
          >
            Search
          </button>
          {searchApplied && (
            <button
              type="button"
              onClick={() => {
                setQ('');
                setSearchApplied('');
                setPage(1);
              }}
              className="min-h-10 px-3 border border-[#E2DFD7] text-xs"
            >
              Reset
            </button>
          )}
        </form>

        <DataTable
          columns={columns}
          rows={customers}
          rowKey={(c) => c.id}
          loading={loading}
          pagination={pagination}
          onPageChange={setPage}
          toolbarExtra={
            <span className="font-mono text-[11px] text-[#575A63]">
              {pagination.total} registered buyer accounts
            </span>
          }
        />

        <Drawer
          open={drawerOpen}
          onClose={() => setDrawerOpen(false)}
          title={detail?.customer.name || 'Customer Profile'}
          subtitle={detail?.customer.email}
          widthClass="max-w-2xl"
        >
          {detailLoading || !detail ? (
            <p className="text-xs font-mono text-[#575A63]">Loading customer profile...</p>
          ) : (
            <div className="space-y-6">
              {/* Summary Strip */}
              <div className="grid grid-cols-3 gap-3">
                <div className="bg-[#F7F6F2] border border-[#E2DFD7] p-3">
                  <p className="text-[10px] font-mono uppercase text-[#575A63]">Orders</p>
                  <p className="mt-1 font-display text-lg font-bold tabular-nums">
                    {detail.stats.orderCount}
                  </p>
                </div>
                <div className="bg-[#F7F6F2] border border-[#E2DFD7] p-3">
                  <p className="text-[10px] font-mono uppercase text-[#575A63]">Lifetime Spend</p>
                  <p className="mt-1 font-display text-lg font-bold tabular-nums">
                    {formatPKR(detail.stats.totalSpentPaisa)}
                  </p>
                </div>
                <div className="bg-[#F7F6F2] border border-[#E2DFD7] p-3">
                  <p className="text-[10px] font-mono uppercase text-[#575A63]">Phone</p>
                  <p className="mt-1 font-mono text-xs font-semibold truncate">
                    {detail.customer.phone || 'Not saved'}
                  </p>
                </div>
              </div>

              {/* Saved Addresses */}
              <div className="space-y-2">
                <h3 className="font-display text-xs font-bold uppercase tracking-wider text-[#575A63]">
                  Saved Delivery Addresses ({detail.customer.savedAddresses?.length || 0})
                </h3>
                {(detail.customer.savedAddresses || []).length === 0 ? (
                  <p className="text-xs text-[#575A63]">No saved addresses on account.</p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {(detail.customer.savedAddresses || []).map((addr, i) => (
                      <div key={i} className="border border-[#E2DFD7] p-3 text-xs space-y-1">
                        <div className="flex items-center justify-between">
                          <span className="font-semibold text-[#0E0F12]">{addr.label}</span>
                          {addr.isDefault && <StatusPill value="ACTIVE" label="DEFAULT" />}
                        </div>
                        <p className="text-[#0E0F12]">{addr.fullName}</p>
                        <p className="text-[#575A63]">
                          {addr.area}, {addr.city}, {addr.province}
                        </p>
                        <p className="font-mono text-[11px] text-[#575A63]">{addr.phone}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Order History */}
              <div className="space-y-2">
                <h3 className="font-display text-xs font-bold uppercase tracking-wider text-[#575A63]">
                  Order History ({detail.orders.length})
                </h3>
                {detail.orders.length === 0 ? (
                  <p className="text-xs text-[#575A63]">No orders placed yet.</p>
                ) : (
                  <div className="divide-y divide-[#ECEAE4] border border-[#E2DFD7]">
                    {detail.orders.map((o) => (
                      <Link
                        key={o.id}
                        href={`/orders/${o.id}`}
                        className="p-3 flex items-center justify-between gap-2 text-xs hover:bg-[#F7F6F2]"
                      >
                        <div>
                          <span className="font-mono font-bold text-[#0E0F12]">
                            {o.orderNumber}
                          </span>
                          <p className="text-[11px] text-[#575A63]">
                            {new Date(o.createdAt).toLocaleDateString()} · {o.shippingAddress.city}
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-semibold tabular-nums">
                            {formatPKR(o.totalPaisa)}
                          </span>
                          <StatusPill value={o.fulfillmentStatus} />
                        </div>
                      </Link>
                    ))}
                  </div>
                )}
              </div>

              {/* Internal Notes */}
              <div className="space-y-2.5 border-t border-[#ECEAE4] pt-4">
                <h3 className="font-display text-xs font-bold uppercase tracking-wider text-[#575A63] inline-flex items-center gap-1.5">
                  <UserCheck className="w-3.5 h-3.5" aria-hidden="true" />
                  Internal Support Notes
                </h3>
                <div className="space-y-1.5">
                  {(detail.customer.notes || []).length === 0 ? (
                    <p className="text-xs text-[#575A63]">No support notes recorded.</p>
                  ) : (
                    detail.customer.notes.map((n, idx) => (
                      <div key={idx} className="bg-[#F7F6F2] border border-[#E2DFD7] px-3 py-2 text-xs">
                        {n}
                      </div>
                    ))
                  )}
                </div>

                <form onSubmit={addNote} className="flex gap-2 pt-1">
                  <input
                    type="text"
                    disabled={!canWriteNotes || noteBusy}
                    value={noteInput}
                    onChange={(e) => setNoteInput(e.target.value)}
                    placeholder={
                      isDemoAdmin
                        ? 'Adding CRM notes is disabled for DEMO_ADMIN'
                        : 'Add internal delivery preference or support note...'
                    }
                    aria-label="New internal customer note"
                    className="flex-1 min-h-10 px-3 text-xs border border-[#E2DFD7] focus:outline-none focus:border-[#0E0F12] disabled:bg-[#ECEAE4]"
                  />
                  <button
                    type="submit"
                    disabled={!canWriteNotes || noteBusy || !noteInput.trim()}
                    className="min-h-10 px-4 bg-[#0E0F12] text-white text-xs font-semibold disabled:opacity-40"
                  >
                    {noteBusy ? 'Adding...' : 'Add Note'}
                  </button>
                </form>
              </div>
            </div>
          )}
        </Drawer>
      </div>
    </AdminShell>
  );
}

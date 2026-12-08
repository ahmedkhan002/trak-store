'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useAdminAuth } from '@/components/AdminAuthProvider';
import { AdminShell } from '@/components/AdminShell';
import type { AdminAuditLog, PaginationMeta } from '@/components/AdminTypes';
import { DataTable, type DataTableColumn } from '@/components/ui/DataTable';
import { DateRangePicker } from '@/components/ui/DateRangePicker';
import { Drawer } from '@/components/ui/Drawer';
import { Select } from '@/components/ui/Select';
import { StatusPill } from '@/components/ui/StatusPill';

export default function AdminAuditLogsPage() {
  const { apiFetch, token, notify } = useAdminAuth();

  const [actor, setActor] = useState('');
  const [action, setAction] = useState('');
  const [resourceType, setResourceType] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [page, setPage] = useState(1);

  const [logs, setLogs] = useState<AdminAuditLog[]>([]);
  const [pagination, setPagination] = useState<PaginationMeta>({
    page: 1,
    limit: 40,
    total: 0,
    totalPages: 1,
  });
  const [loading, setLoading] = useState(true);
  const [selectedLog, setSelectedLog] = useState<AdminAuditLog | null>(null);

  const loadLogs = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try {
      const qs = new URLSearchParams({ page: String(page), limit: '40' });
      if (actor.trim()) qs.set('actor', actor.trim());
      if (action.trim()) qs.set('action', action.trim());
      if (resourceType) qs.set('resourceType', resourceType);
      if (from) qs.set('from', from);
      if (to) qs.set('to', to);

      const res = await apiFetch<{ logs: AdminAuditLog[]; pagination: PaginationMeta }>(
        `/admin/audit-logs?${qs.toString()}`
      );
      setLogs(res.logs || []);
      setPagination(res.pagination);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to load audit logs', 'error');
    } finally {
      setLoading(false);
    }
  }, [token, page, actor, action, resourceType, from, to, apiFetch, notify]);

  useEffect(() => {
    void loadLogs();
  }, [loadLogs]);

  const columns: DataTableColumn<AdminAuditLog>[] = [
    {
      key: 'createdAt',
      header: 'Timestamp',
      hideable: false,
      render: (l) => (
        <span className="font-mono text-[11px] text-[#575A63] whitespace-nowrap">
          {new Date(l.createdAt).toLocaleString()}
        </span>
      ),
    },
    {
      key: 'actor',
      header: 'Actor',
      render: (l) => (
        <div>
          <p className="font-mono text-xs font-semibold text-[#0E0F12]">{l.actorEmail}</p>
          <p className="font-mono text-[10px] text-[#575A63]">{l.actorRole}</p>
        </div>
      ),
    },
    {
      key: 'action',
      header: 'Action',
      render: (l) => <StatusPill value={l.action} tone="neutral" />,
    },
    {
      key: 'resource',
      header: 'Resource',
      render: (l) => (
        <span className="font-mono text-[11px]">
          {l.resourceType} / <strong>{l.resourceId}</strong>
        </span>
      ),
    },
    {
      key: 'diff',
      header: 'Before / After',
      align: 'right',
      hideable: false,
      render: (l) => (
        <button
          type="button"
          onClick={() => setSelectedLog(l)}
          className="min-h-8 px-2.5 border border-[#E2DFD7] bg-white text-[11px] font-semibold hover:bg-[#ECEAE4]"
        >
          Inspect Diff
        </button>
      ),
    },
  ];

  return (
    <AdminShell
      breadcrumbs={[{ label: 'Dashboard', href: '/' }, { label: 'Audit Logs' }]}
      requiredPermission="audit:read"
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-display text-xl sm:text-2xl font-bold text-[#0E0F12]">
              Immutable Operations Audit Log
            </h1>
            <p className="text-xs text-[#575A63]">
              Every product change, stock delta, refund, CMS update, and RBAC mutation with inspectable before/after snapshots.
            </p>
          </div>
          <DateRangePicker
            showPresets={false}
            value={{ from, to }}
            onChange={(next) => {
              setPage(1);
              setFrom(next.from);
              setTo(next.to);
            }}
          />
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            setPage(1);
            void loadLogs();
          }}
          className="bg-white border border-[#E2DFD7] p-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5"
        >
          <input
            type="text"
            value={actor}
            onChange={(e) => {
              setPage(1);
              setActor(e.target.value);
            }}
            placeholder="Filter by actor email..."
            aria-label="Filter by actor email"
            className="min-h-10 px-3 text-xs border border-[#E2DFD7] focus:outline-none focus:border-[#0E0F12]"
          />
          <input
            type="text"
            value={action}
            onChange={(e) => {
              setPage(1);
              setAction(e.target.value);
            }}
            placeholder="Filter by action e.g. REFUND..."
            aria-label="Filter by action"
            className="min-h-10 px-3 text-xs border border-[#E2DFD7] focus:outline-none focus:border-[#0E0F12]"
          />
          <Select
            aria-label="Filter by resource type"
            value={resourceType}
            onChange={(e) => {
              setPage(1);
              setResourceType(e.target.value);
            }}
            options={[
              { value: '', label: 'All resources' },
              { value: 'PRODUCT', label: 'PRODUCT' },
              { value: 'VARIANT', label: 'VARIANT' },
              { value: 'ORDER', label: 'ORDER' },
              { value: 'USER', label: 'USER' },
              { value: 'DISCOUNT', label: 'DISCOUNT' },
              { value: 'CMS', label: 'CMS' },
              { value: 'COLLECTION', label: 'COLLECTION' },
              { value: 'JOURNAL', label: 'JOURNAL' },
              { value: 'SETTINGS', label: 'SETTINGS' },
              { value: 'SYSTEM', label: 'SYSTEM' },
            ]}
          />
          <button
            type="submit"
            className="min-h-10 px-4 bg-[#0E0F12] text-white text-xs font-semibold hover:bg-[#23262E]"
          >
            Apply Filters
          </button>
          {(actor || action || resourceType || from || to) && (
            <button
              type="button"
              onClick={() => {
                setActor('');
                setAction('');
                setResourceType('');
                setFrom('');
                setTo('');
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
          rows={logs}
          rowKey={(l) => l.id}
          loading={loading}
          pagination={pagination}
          onPageChange={setPage}
          toolbarExtra={
            <span className="font-mono text-[11px] text-[#575A63]">
              {pagination.total} audit events recorded
            </span>
          }
        />

        <Drawer
          open={Boolean(selectedLog)}
          onClose={() => setSelectedLog(null)}
          title={selectedLog ? `Audit Event — ${selectedLog.action}` : 'Audit Event'}
          subtitle={
            selectedLog
              ? `${selectedLog.actorEmail} (${selectedLog.actorRole}) · ${new Date(selectedLog.createdAt).toLocaleString()}`
              : undefined
          }
          widthClass="max-w-xl"
        >
          {selectedLog && (
            <div className="space-y-4 text-xs">
              <div className="bg-[#F7F6F2] border border-[#E2DFD7] p-3 font-mono space-y-1">
                <p>
                  Resource: <strong>{selectedLog.resourceType}</strong> / {selectedLog.resourceId}
                </p>
                <p>Actor ID: {selectedLog.actorId}</p>
              </div>

              <div className="space-y-1.5">
                <p className="font-mono text-[10px] uppercase text-[#575A63]">Before Snapshot</p>
                <pre className="p-3 bg-[#FEF2F2] border border-[#FECACA] font-mono text-[11px] overflow-x-auto">
                  {selectedLog.before ? JSON.stringify(selectedLog.before, null, 2) : 'null (creation or action event)'}
                </pre>
              </div>

              <div className="space-y-1.5">
                <p className="font-mono text-[10px] uppercase text-[#575A63]">After Snapshot</p>
                <pre className="p-3 bg-[#ECFDF5] border border-[#A7F3D0] font-mono text-[11px] overflow-x-auto">
                  {selectedLog.after ? JSON.stringify(selectedLog.after, null, 2) : 'null'}
                </pre>
              </div>

              <div className="space-y-1.5">
                <p className="font-mono text-[10px] uppercase text-[#575A63]">Event Metadata</p>
                <pre className="p-3 bg-[#F7F6F2] border border-[#E2DFD7] font-mono text-[11px] overflow-x-auto">
                  {JSON.stringify(selectedLog.details || {}, null, 2)}
                </pre>
              </div>
            </div>
          )}
        </Drawer>
      </div>
    </AdminShell>
  );
}

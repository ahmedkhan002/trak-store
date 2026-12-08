'use client';

import React, { useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronLeft, ChevronRight, SlidersHorizontal } from 'lucide-react';
import type { PaginationMeta } from '../AdminTypes';

export interface DataTableColumn<T> {
  key: string;
  header: string;
  sortable?: boolean;
  align?: 'left' | 'right' | 'center';
  hideable?: boolean;
  defaultHidden?: boolean;
  className?: string;
  render: (row: T) => React.ReactNode;
}

export interface DataTableProps<T> {
  columns: DataTableColumn<T>[];
  rows: T[];
  rowKey: (row: T) => string;
  loading?: boolean;
  emptyTitle?: string;
  emptyDescription?: string;
  emptyAction?: React.ReactNode;
  pagination?: PaginationMeta;
  onPageChange?: (page: number) => void;
  sortKey?: string;
  sortOrder?: 'asc' | 'desc';
  onSortChange?: (key: string) => void;
  selectable?: boolean;
  selectedIds?: string[];
  onSelectionChange?: (ids: string[]) => void;
  toolbarExtra?: React.ReactNode;
  enableColumnVisibility?: boolean;
}

export function DataTable<T>({
  columns,
  rows,
  rowKey,
  loading = false,
  emptyTitle = 'No matching records',
  emptyDescription = 'Try adjusting your search or filter criteria.',
  emptyAction,
  pagination,
  onPageChange,
  sortKey,
  sortOrder,
  onSortChange,
  selectable = false,
  selectedIds = [],
  onSelectionChange,
  toolbarExtra,
  enableColumnVisibility = true,
}: DataTableProps<T>) {
  const [hiddenCols, setHiddenCols] = useState<Record<string, boolean>>(() => {
    const init: Record<string, boolean> = {};
    for (const c of columns) {
      if (c.defaultHidden) init[c.key] = true;
    }
    return init;
  });
  const [colMenuOpen, setColMenuOpen] = useState(false);
  const colMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onDoc = (e: MouseEvent) => {
      if (colMenuRef.current && !colMenuRef.current.contains(e.target as Node)) {
        setColMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, []);

  const visibleColumns = columns.filter((c) => !hiddenCols[c.key]);
  const allRowIds = rows.map(rowKey);
  const allSelected =
    selectable && allRowIds.length > 0 && allRowIds.every((id) => selectedIds.includes(id));

  const toggleAll = () => {
    if (!onSelectionChange) return;
    if (allSelected) {
      onSelectionChange(selectedIds.filter((id) => !allRowIds.includes(id)));
    } else {
      onSelectionChange(Array.from(new Set([...selectedIds, ...allRowIds])));
    }
  };

  const toggleRow = (id: string) => {
    if (!onSelectionChange) return;
    if (selectedIds.includes(id)) {
      onSelectionChange(selectedIds.filter((x) => x !== id));
    } else {
      onSelectionChange([...selectedIds, id]);
    }
  };

  return (
    <div className="bg-white border border-[#E2DFD7]">
      {(toolbarExtra || enableColumnVisibility) && (
        <div className="px-4 py-2.5 border-b border-[#E2DFD7] bg-[#F7F6F2]/70 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2 min-w-0">{toolbarExtra}</div>
          {enableColumnVisibility && columns.some((c) => c.hideable !== false) && (
            <div ref={colMenuRef} className="relative ml-auto">
              <button
                type="button"
                aria-expanded={colMenuOpen}
                onClick={() => setColMenuOpen((v) => !v)}
                className="min-h-9 px-3 bg-white border border-[#E2DFD7] text-xs font-medium text-[#0E0F12] inline-flex items-center gap-1.5 hover:bg-[#ECEAE4]"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Columns</span>
              </button>
              {colMenuOpen && (
                <div className="absolute right-0 mt-1 w-48 bg-white border border-[#0E0F12] p-2 z-30 space-y-1">
                  <p className="px-2 py-1 text-[10px] font-mono uppercase text-[#575A63]">
                    Toggle Columns
                  </p>
                  {columns
                    .filter((c) => c.hideable !== false)
                    .map((c) => (
                      <label
                        key={c.key}
                        className="flex items-center gap-2 px-2 py-1.5 text-xs hover:bg-[#F7F6F2] cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={!hiddenCols[c.key]}
                          onChange={() =>
                            setHiddenCols((prev) => ({ ...prev, [c.key]: !prev[c.key] }))
                          }
                          className="accent-[#0E0F12]"
                        />
                        <span>{c.header}</span>
                      </label>
                    ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      <div className="overflow-x-auto">
        <table className="w-full text-xs text-left tabular-nums border-collapse">
          <thead>
            <tr className="border-b border-[#E2DFD7] bg-[#ECEAE4]/70 text-[#575A63]">
              {selectable && (
                <th className="w-10 py-3 px-3">
                  <input
                    type="checkbox"
                    aria-label="Select all rows on page"
                    checked={allSelected}
                    onChange={toggleAll}
                    className="accent-[#0E0F12] w-4 h-4"
                  />
                </th>
              )}
              {visibleColumns.map((col) => {
                const isSorted = sortKey === col.key;
                const alignCls =
                  col.align === 'right'
                    ? 'text-right'
                    : col.align === 'center'
                      ? 'text-center'
                      : 'text-left';
                return (
                  <th
                    key={col.key}
                    scope="col"
                    aria-sort={
                      col.sortable && isSorted
                        ? sortOrder === 'asc'
                          ? 'ascending'
                          : 'descending'
                        : undefined
                    }
                    className={`py-3 px-4 font-semibold whitespace-nowrap ${alignCls} ${col.className || ''}`}
                  >
                    {col.sortable && onSortChange ? (
                      <button
                        type="button"
                        onClick={() => onSortChange(col.key)}
                        className="inline-flex items-center gap-1 hover:text-[#0E0F12] font-semibold"
                      >
                        <span>{col.header}</span>
                        {isSorted ? (
                          sortOrder === 'asc' ? (
                            <ArrowUp className="w-3.5 h-3.5 text-[#0E0F12]" aria-hidden="true" />
                          ) : (
                            <ArrowDown className="w-3.5 h-3.5 text-[#0E0F12]" aria-hidden="true" />
                          )
                        ) : (
                          <ArrowUpDown className="w-3 h-3 opacity-50" aria-hidden="true" />
                        )}
                      </button>
                    ) : (
                      col.header
                    )}
                  </th>
                );
              })}
            </tr>
          </thead>

          <tbody className="divide-y divide-[#ECEAE4]">
            {loading ? (
              Array.from({ length: 6 }).map((_, idx) => (
                <tr key={`skeleton-${idx}`}>
                  {selectable && (
                    <td className="py-3.5 px-3">
                      <div className="w-4 h-4 bg-[#ECEAE4] animate-pulse" />
                    </td>
                  )}
                  {visibleColumns.map((col) => (
                    <td key={`${col.key}-sk-${idx}`} className="py-3.5 px-4">
                      <div className="h-4 bg-[#ECEAE4] animate-pulse w-3/4" />
                    </td>
                  ))}
                </tr>
              ))
            ) : rows.length === 0 ? (
              <tr>
                <td
                  colSpan={visibleColumns.length + (selectable ? 1 : 0)}
                  className="py-12 px-4 text-center"
                >
                  <p className="font-display text-sm font-bold text-[#0E0F12]">{emptyTitle}</p>
                  <p className="mt-1 text-xs text-[#575A63]">{emptyDescription}</p>
                  {emptyAction && <div className="mt-4">{emptyAction}</div>}
                </td>
              </tr>
            ) : (
              rows.map((row) => {
                const id = rowKey(row);
                const checked = selectable && selectedIds.includes(id);
                return (
                  <tr
                    key={id}
                    className={`hover:bg-[#F7F6F2]/80 transition-colors ${
                      checked ? 'bg-[#C8F000]/15' : ''
                    }`}
                  >
                    {selectable && (
                      <td className="py-3 px-3 align-middle">
                        <input
                          type="checkbox"
                          aria-label={`Select row ${id}`}
                          checked={checked}
                          onChange={() => toggleRow(id)}
                          className="accent-[#0E0F12] w-4 h-4"
                        />
                      </td>
                    )}
                    {visibleColumns.map((col) => {
                      const alignCls =
                        col.align === 'right'
                          ? 'text-right'
                          : col.align === 'center'
                            ? 'text-center'
                            : 'text-left';
                      return (
                        <td
                          key={col.key}
                          className={`py-3 px-4 align-middle ${alignCls} ${col.className || ''}`}
                        >
                          {col.render(row)}
                        </td>
                      );
                    })}
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {pagination && pagination.total > 0 && (
        <div className="px-4 py-3 border-t border-[#E2DFD7] bg-[#F7F6F2]/50 flex flex-wrap items-center justify-between gap-3 text-xs">
          <p className="text-[#575A63] font-mono tabular-nums">
            Showing page <strong className="text-[#0E0F12]">{pagination.page}</strong> of{' '}
            <strong className="text-[#0E0F12]">{pagination.totalPages}</strong> ({pagination.total}{' '}
            records)
          </p>
          {onPageChange && pagination.totalPages > 1 && (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={pagination.page <= 1}
                onClick={() => onPageChange(pagination.page - 1)}
                aria-label="Previous page"
                className="min-h-9 px-2.5 border border-[#E2DFD7] bg-white text-[#0E0F12] inline-flex items-center gap-1 hover:bg-[#ECEAE4] disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                <span>Prev</span>
              </button>
              <button
                type="button"
                disabled={pagination.page >= pagination.totalPages}
                onClick={() => onPageChange(pagination.page + 1)}
                aria-label="Next page"
                className="min-h-9 px-2.5 border border-[#E2DFD7] bg-white text-[#0E0F12] inline-flex items-center gap-1 hover:bg-[#ECEAE4] disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <span>Next</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

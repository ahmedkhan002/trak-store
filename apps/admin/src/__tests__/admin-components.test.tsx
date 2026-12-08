import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { productCreateSchema } from '@trak/shared';
import { DataTable, type DataTableColumn } from '../components/ui/DataTable';
import { StatusPill } from '../components/ui/StatusPill';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';

interface SampleRow {
  id: string;
  sku: string;
  stock: number;
}

describe('Admin UI primitives & shared schema guards', () => {
  it('renders DataTable rows, triggers sorting, pagination, and empty state', () => {
    const onSortChange = vi.fn();
    const onPageChange = vi.fn();
    const onSelectionChange = vi.fn();

    const cols: DataTableColumn<SampleRow>[] = [
      { key: 'sku', header: 'SKU', sortable: true, render: (r) => r.sku },
      { key: 'stock', header: 'Stock', sortable: true, align: 'right', render: (r) => r.stock },
    ];

    render(
      <DataTable
        columns={cols}
        rows={[
          { id: '1', sku: 'TRK-A-41', stock: 12 },
          { id: '2', sku: 'TRK-B-42', stock: 2 },
        ]}
        rowKey={(r) => r.id}
        selectable
        selectedIds={['1']}
        onSelectionChange={onSelectionChange}
        sortKey="stock"
        sortOrder="asc"
        onSortChange={onSortChange}
        pagination={{ page: 1, limit: 2, total: 6, totalPages: 3 }}
        onPageChange={onPageChange}
      />
    );

    expect(screen.getByText('TRK-A-41')).toBeInTheDocument();
    expect(screen.getByText('TRK-B-42')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /sku/i }));
    expect(onSortChange).toHaveBeenCalledWith('sku');

    fireEvent.click(screen.getByRole('button', { name: /next page/i }));
    expect(onPageChange).toHaveBeenCalledWith(2);

    fireEvent.click(screen.getByLabelText('Select row 2'));
    expect(onSelectionChange).toHaveBeenCalledWith(['1', '2']);
  });

  it('renders DataTable empty state cleanly', () => {
    render(
      <DataTable
        columns={[{ key: 'sku', header: 'SKU', render: () => null }]}
        rows={[]}
        rowKey={(r: SampleRow) => r.id}
        emptyTitle="No matching SKUs"
      />
    );
    expect(screen.getByText('No matching SKUs')).toBeInTheDocument();
  });

  it('renders StatusPill semantic badges consistently', () => {
    render(<StatusPill value="DELIVERED" />);
    expect(screen.getByText('DELIVERED')).toBeInTheDocument();
  });

  it('enforces typed phrase confirmation inside ConfirmDialog before enabling confirm', async () => {
    const onConfirm = vi.fn();
    render(
      <ConfirmDialog
        open
        onClose={vi.fn()}
        onConfirm={onConfirm}
        title="Reset Demo Database"
        description="Restores initial dataset."
        confirmLabel="Restore Dataset"
        requireTextMatch="RESET"
      />
    );

    const btn = screen.getByRole('button', { name: 'Restore Dataset' });
    expect(btn).toBeDisabled();

    fireEvent.change(screen.getByPlaceholderText('RESET'), { target: { value: 'RESET' } });
    expect(btn).toBeEnabled();
    fireEvent.click(btn);
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it('validates product creation payload using shared Zod productCreateSchema', () => {
    const invalid = productCreateSchema.safeParse({
      title: 'A',
      slug: 'INVALID SLUG',
      pricePaisa: -500,
    });
    expect(invalid.success).toBe(false);

    const valid = productCreateSchema.safeParse({
      title: 'TRAK Apex Test Runner',
      slug: 'trak-apex-test-runner',
      subtitle: 'Breathable urban court trainer',
      description: 'Engineered footwear crafted for urban concrete durability.',
      category: 'mens-shoes',
      collectionSlug: 'kinetic-asphalt',
      pricePaisa: 1950000,
      images: ['/images/products/p88-0.jpg'],
      story: {
        kicker: 'Lab Edition',
        origin: 'Born along Clifton concrete courts in Karachi.',
        inspiration: 'Geometric structural seams for ankle stability.',
        materials: ['Full-grain cowhide leather'],
        construction: '360-degree cupsole stitch construction.',
        designDetails: ['Waxed flat laces'],
      },
      variants: [
        {
          sku: 'TRK-APEX-TST-42',
          colorName: 'Obsidian',
          colorHex: '#0E0F12',
          sizeEu: 42,
          stock: 8,
          lowStockThreshold: 4,
        },
      ],
    });
    expect(valid.success).toBe(true);
  });
});

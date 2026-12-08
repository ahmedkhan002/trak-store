import React from 'react';
import '@testing-library/jest-dom/vitest';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { SizeSelector } from '@/components/ui/SizeSelector';
import { QuantityStepper } from '@/components/ui/QuantityStepper';
import { CouponInput } from '@/components/CouponInput';
import { ShopCatalogClient } from '@/components/ShopCatalogClient';
import type { ProductDTO } from '@/lib/types';

const mockReplace = vi.fn();
let mockSearchParams = new URLSearchParams();

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    push: vi.fn(),
    replace: mockReplace,
  }),
  usePathname: () => '/shop',
  useSearchParams: () => mockSearchParams,
}));

vi.mock('next/image', () => ({
  default: (props: React.ImgHTMLAttributes<HTMLImageElement> & { fill?: boolean; priority?: boolean }) => {
    const cleanProps = { ...props };
    delete cleanProps.fill;
    delete cleanProps.priority;
    // eslint-disable-next-line @next/next/no-img-element
    return <img {...cleanProps} alt={cleanProps.alt || ''} />;
  },
}));

vi.mock('next/link', () => ({
  default: ({
    href,
    children,
    ...rest
  }: React.AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

vi.mock('@/components/StoreProvider', () => ({
  useStore: () => ({
    wishlistIds: [],
    toggleWishlist: vi.fn(),
    addToCart: vi.fn(),
  }),
}));

const mockApiFetch = vi.fn();
vi.mock('@/lib/api', () => ({
  apiFetch: (...args: unknown[]) => mockApiFetch(...args),
}));

describe('SizeSelector', () => {
  it('disables out-of-stock sizes by default and calls onSelect for available sizes', async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();
    render(
      <SizeSelector
        options={[
          { sku: 'SKU-40', sizeEu: 40, stock: 5 },
          { sku: 'SKU-41', sizeEu: 41, stock: 0 },
          { sku: 'SKU-42', sizeEu: 42, stock: 2 },
        ]}
        selectedSize={40}
        onSelect={onSelect}
      />
    );

    const btn40 = screen.getByRole('button', { name: 'EU 40' });
    const btn41 = screen.getByRole('button', { name: 'EU 41 (out of stock)' });
    const btn42 = screen.getByRole('button', { name: 'EU 42' });

    expect(btn40).toHaveAttribute('aria-pressed', 'true');
    expect(btn41).toBeDisabled();
    await user.click(btn42);
    expect(onSelect).toHaveBeenCalledWith(42);
  });

  it('allows selecting out-of-stock sizes when allowSelectOutOfStock is true', async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();
    render(
      <SizeSelector
        options={[{ sku: 'SKU-41', sizeEu: 41, stock: 0 }]}
        selectedSize={null}
        allowSelectOutOfStock={true}
        onSelect={onSelect}
      />
    );

    const btn41 = screen.getByRole('button', { name: 'EU 41 (out of stock)' });
    expect(btn41).toBeEnabled();
    await user.click(btn41);
    expect(onSelect).toHaveBeenCalledWith(41);
  });
});

describe('QuantityStepper', () => {
  it('enforces min/max bounds and increments/decrements accurately', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const { rerender } = render(
      <QuantityStepper value={1} min={1} max={3} itemLabel="Apex" onChange={onChange} />
    );

    const decBtn = screen.getByRole('button', { name: 'Decrease Apex quantity' });
    const incBtn = screen.getByRole('button', { name: 'Increase Apex quantity' });

    expect(decBtn).toBeDisabled();
    expect(incBtn).toBeEnabled();

    await user.click(incBtn);
    expect(onChange).toHaveBeenCalledWith(2);

    rerender(<QuantityStepper value={3} min={1} max={3} itemLabel="Apex" onChange={onChange} />);
    expect(incBtn).toBeDisabled();
    await user.click(decBtn);
    expect(onChange).toHaveBeenCalledWith(2);
  });
});

describe('CouponInput', () => {
  beforeEach(() => {
    mockApiFetch.mockReset();
  });

  it('validates a valid coupon via API and calls onApply', async () => {
    const user = userEvent.setup();
    const onApply = vi.fn();
    mockApiFetch.mockResolvedValueOnce({
      coupon: {
        code: 'TRAK10',
        type: 'PERCENTAGE',
        value: 10,
        minOrderPaisa: 0,
      },
      preview: { discountPaisa: 185000 },
    });

    render(
      <CouponInput
        subtotalPaisa={1850000}
        city="Karachi"
        appliedCoupon={null}
        onApply={onApply}
        onClear={vi.fn()}
      />
    );

    await user.type(screen.getByPlaceholderText(/Coupon/i), 'trak10');
    await user.click(screen.getByRole('button', { name: 'Apply' }));

    await waitFor(() => {
      expect(onApply).toHaveBeenCalledWith(
        expect.objectContaining({ code: 'TRAK10' }),
        185000
      );
    });
  });

  it('displays an inline error alert for invalid coupons and supports clearing applied coupons', async () => {
    const user = userEvent.setup();
    const onClear = vi.fn();
    mockApiFetch.mockRejectedValueOnce(new Error('Coupon BADCODE does not exist'));

    const { rerender } = render(
      <CouponInput
        subtotalPaisa={1850000}
        appliedCoupon={null}
        onApply={vi.fn()}
        onClear={onClear}
      />
    );

    await user.type(screen.getByPlaceholderText(/Coupon/i), 'BADCODE');
    await user.click(screen.getByRole('button', { name: 'Apply' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Coupon BADCODE does not exist');

    rerender(
      <CouponInput
        subtotalPaisa={1850000}
        appliedCoupon={{
          code: 'TRAK10',
          type: 'PERCENTAGE',
          value: 10,
          minOrderPaisa: 0,
        }}
        onApply={vi.fn()}
        onClear={onClear}
      />
    );

    await user.click(screen.getByRole('button', { name: 'Remove coupon' }));
    expect(onClear).toHaveBeenCalledTimes(1);
  });
});

describe('ShopCatalogClient filters', () => {
  const sampleProduct: ProductDTO = {
    id: 'prod-1',
    title: 'TRAK Karachi Apex High',
    slug: 'trak-karachi-apex-high',
    subtitle: 'Sculpted urban leather runner',
    description: 'Editorial runner',
    category: 'limited-drops',
    collectionSlug: 'monolith-drops',
    tags: ['apex'],
    pricePaisa: 2150000,
    compareAtPricePaisa: null,
    images: ['/images/editorial/hero-kinetic-asphalt.jpg'],
    status: 'PUBLISHED',
    isNewArrival: true,
    isFeatured: true,
    dropEndsAt: null,
    ratingAverage: 4.9,
    reviewCount: 4,
    totalStock: 10,
    hasLowStock: false,
    story: {
      kicker: 'Edition 01',
      origin: 'Karachi',
      inspiration: 'Asphalt',
      materials: ['Leather'],
      construction: 'Cupsole',
      designDetails: ['Stitch'],
    },
  };

  beforeEach(() => {
    mockReplace.mockReset();
    mockSearchParams = new URLSearchParams();
    mockApiFetch.mockResolvedValue({
      items: [sampleProduct],
      pagination: { total: 1, totalPages: 1 },
    });
  });

  it('renders products and updates URL query when selecting a category or size filter', async () => {
    const user = userEvent.setup();
    render(<ShopCatalogClient initialItems={[sampleProduct]} initialTotal={1} />);

    expect(await screen.findByText('TRAK Karachi Apex High')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Trail & Running' }));
    expect(mockReplace).toHaveBeenCalledWith('/shop?category=trail-running', { scroll: false });

    await user.selectOptions(screen.getByLabelText('Filter by EU size'), '42');
    expect(mockReplace).toHaveBeenCalledWith('/shop?category=trail-running&size=42', { scroll: false });
  });

  it('displays active-filter chips from URL and clears all filters when requested', async () => {
    const user = userEvent.setup();
    mockSearchParams = new URLSearchParams('category=limited-drops&size=42');

    render(<ShopCatalogClient initialItems={[sampleProduct]} initialTotal={1} />);

    expect(await screen.findByRole('button', { name: /EU 42/i })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Clear All' }));
    expect(mockReplace).toHaveBeenCalledWith('/shop', { scroll: false });
  });
});

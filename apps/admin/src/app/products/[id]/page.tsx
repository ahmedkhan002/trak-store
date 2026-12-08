'use client';

import React, { use, useEffect, useState } from 'react';
import { useAdminAuth } from '@/components/AdminAuthProvider';
import { AdminShell } from '@/components/AdminShell';
import type { AdminProduct } from '@/components/AdminTypes';
import { ProductEditorForm } from '@/components/products/ProductEditorForm';

export default function EditProductPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const { apiFetch, token } = useAdminAuth();
  const [product, setProduct] = useState<AdminProduct | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!token || !id) return;
    let active = true;
    setLoading(true);
    setError(null);
    apiFetch<{ product: AdminProduct }>(`/admin/products/${id}`)
      .then((res) => {
        if (active) setProduct(res.product);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Failed to load product');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [token, id, apiFetch]);

  return (
    <AdminShell
      breadcrumbs={[
        { label: 'Dashboard', href: '/' },
        { label: 'Products & SEO', href: '/products' },
        { label: product?.title || 'Product Editor' },
      ]}
      requiredPermission="products:read"
    >
      {loading ? (
        <div className="bg-white border border-[#E2DFD7] p-8 text-xs font-mono text-[#575A63]">
          Loading product record...
        </div>
      ) : error || !product ? (
        <div role="alert" className="bg-[#FEF2F2] border border-[#FECACA] p-6 text-xs text-[#991B1B]">
          {error || 'Product not found'}
        </div>
      ) : (
        <ProductEditorForm mode="edit" initialProduct={product} />
      )}
    </AdminShell>
  );
}

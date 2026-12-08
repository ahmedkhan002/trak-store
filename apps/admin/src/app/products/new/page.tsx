'use client';

import React from 'react';
import { AdminShell } from '@/components/AdminShell';
import { ProductEditorForm } from '@/components/products/ProductEditorForm';

export default function NewProductPage() {
  return (
    <AdminShell
      breadcrumbs={[
        { label: 'Dashboard', href: '/' },
        { label: 'Products & SEO', href: '/products' },
        { label: 'New Product' },
      ]}
      requiredPermission="products:write"
    >
      <ProductEditorForm mode="create" />
    </AdminShell>
  );
}

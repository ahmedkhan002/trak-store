import React from 'react';
import { AdminLoginClient, type DevAccountPreset } from '@/components/auth/AdminLoginClient';

export const dynamic = 'force-dynamic';

const LOCAL_DEV_ACCOUNTS: DevAccountPreset[] = [
  { role: 'OWNER', email: 'owner@trak.demo', pass: 'TrakAdmin2026!', note: 'Full access + Demo Reset + Staff' },
  { role: 'ADMIN', email: 'admin@trak.demo', pass: 'TrakAdmin2026!', note: 'Full ops & settings' },
  { role: 'PRODUCT_MANAGER', email: 'products@trak.demo', pass: 'TrakAdmin2026!', note: 'Catalog, inventory & CMS' },
  { role: 'ORDER_MANAGER', email: 'orders@trak.demo', pass: 'TrakAdmin2026!', note: 'Orders, fulfillment & refunds' },
  { role: 'ANALYST', email: 'analyst@trak.demo', pass: 'TrakAdmin2026!', note: 'Read-only metrics & logs' },
  { role: 'DEMO_ADMIN', email: 'demo-admin@trak.demo', pass: 'TrakDemo2026!', note: 'Safe reviewer (no destructive edits)' },
];

function sanitizeReturnTo(raw?: string | string[]): string {
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (!value || !value.startsWith('/') || value.startsWith('//') || value.startsWith('/login')) {
    return '/';
  }
  return value;
}

export default async function AdminLoginPage({
  searchParams,
}: {
  searchParams: Promise<{ returnTo?: string | string[] }>;
}) {
  const sp = await searchParams;
  const publicDemoMode = process.env.PUBLIC_DEMO_MODE !== 'false';
  const returnTo = sanitizeReturnTo(sp?.returnTo);

  return (
    <AdminLoginClient
      publicDemoMode={publicDemoMode}
      returnTo={returnTo}
      devAccounts={publicDemoMode ? [] : LOCAL_DEV_ACCOUNTS}
    />
  );
}

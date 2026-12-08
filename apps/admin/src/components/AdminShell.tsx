'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Boxes,
  ExternalLink,
  FileText,
  History,
  LayoutDashboard,
  LogOut,
  Mail,
  Megaphone,
  Menu,
  Newspaper,
  Package,
  PanelLeftClose,
  PanelLeftOpen,
  RefreshCw,
  Search,
  Settings,
  ShieldAlert,
  UserCog,
  Users,
  X,
} from 'lucide-react';
import { formatPKR, type AdminPermission } from '@trak/shared';
import { useAdminAuth } from './AdminAuthProvider';
import type { AdminOrder, AdminProduct } from './AdminTypes';
import { Breadcrumbs, type BreadcrumbItem } from './ui/Breadcrumbs';
import { ConfirmDialog } from './ui/ConfirmDialog';
import { Dialog } from './ui/Dialog';
import { PermissionDenied } from './ui/PermissionDenied';
import { StatusPill } from './ui/StatusPill';

interface NavItem {
  href: string;
  label: string;
  permission: AdminPermission;
  icon: React.ReactNode;
}

const NAV_ITEMS: NavItem[] = [
  { href: '/', label: 'Dashboard', permission: 'dashboard:read', icon: <LayoutDashboard className="w-4 h-4 shrink-0" /> },
  { href: '/products', label: 'Products & SEO', permission: 'products:read', icon: <Package className="w-4 h-4 shrink-0" /> },
  { href: '/inventory', label: 'Inventory', permission: 'products:read', icon: <Boxes className="w-4 h-4 shrink-0" /> },
  { href: '/orders', label: 'Orders', permission: 'orders:read', icon: <FileText className="w-4 h-4 shrink-0" /> },
  { href: '/customers', label: 'Customers', permission: 'customers:read', icon: <Users className="w-4 h-4 shrink-0" /> },
  { href: '/marketing', label: 'Marketing & CMS', permission: 'dashboard:read', icon: <Megaphone className="w-4 h-4 shrink-0" /> },
  { href: '/journal', label: 'Journal', permission: 'dashboard:read', icon: <Newspaper className="w-4 h-4 shrink-0" /> },
  { href: '/emails', label: 'Email Logs', permission: 'dashboard:read', icon: <Mail className="w-4 h-4 shrink-0" /> },
  { href: '/settings', label: 'Settings', permission: 'dashboard:read', icon: <Settings className="w-4 h-4 shrink-0" /> },
  { href: '/staff', label: 'Staff & Security', permission: 'staff:manage', icon: <UserCog className="w-4 h-4 shrink-0" /> },
  { href: '/audit-logs', label: 'Audit Logs', permission: 'audit:read', icon: <History className="w-4 h-4 shrink-0" /> },
];

export function AdminShell({
  breadcrumbs,
  requiredPermission,
  children,
}: {
  breadcrumbs: BreadcrumbItem[];
  requiredPermission?: AdminPermission;
  children: React.ReactNode;
}) {
  const { admin, token, booting, can, logout, apiFetch, notify } = useAdminAuth();
  const pathname = usePathname();
  const router = useRouter();

  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);
  const [resetBusy, setResetBusy] = useState(false);

  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchLoading, setSearchLoading] = useState(false);
  const [orderMatches, setOrderMatches] = useState<AdminOrder[]>([]);
  const [productMatches, setProductMatches] = useState<AdminProduct[]>([]);

  useEffect(() => {
    if (!booting && (!admin || !token)) {
      const qs = typeof window !== 'undefined' ? window.location.search : '';
      router.replace(`/login?returnTo=${encodeURIComponent(`${pathname || '/'}${qs}`)}`);
    }
  }, [booting, admin, token, pathname, router]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    if (!searchOpen || !token) return;
    const q = searchQuery.trim();
    if (q.length < 2) {
      setOrderMatches([]);
      setProductMatches([]);
      return;
    }
    const timer = setTimeout(() => {
      setSearchLoading(true);
      Promise.all([
        can('orders:read')
          ? apiFetch<{ orders: AdminOrder[] }>(`/admin/orders?q=${encodeURIComponent(q)}&limit=5`).catch(() => ({ orders: [] }))
          : Promise.resolve({ orders: [] }),
        can('products:read')
          ? apiFetch<{ products: AdminProduct[] }>(`/admin/products?q=${encodeURIComponent(q)}&limit=5`).catch(() => ({ products: [] }))
          : Promise.resolve({ products: [] }),
      ])
        .then(([o, p]) => {
          setOrderMatches(o.orders || []);
          setProductMatches(p.products || []);
        })
        .finally(() => setSearchLoading(false));
    }, 200);
    return () => clearTimeout(timer);
  }, [searchOpen, searchQuery, token, can, apiFetch]);

  const handleDemoReset = async () => {
    setResetBusy(true);
    try {
      await apiFetch('/admin/demo/reset', { method: 'POST' });
      notify('Demo catalog, inventory, and orders restored to pristine state.', 'success');
      setResetOpen(false);
      router.refresh();
      window.location.reload();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Demo reset failed', 'error');
    } finally {
      setResetBusy(false);
    }
  };

  if (booting || !admin || !token) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F7F6F2] text-xs font-mono text-[#575A63]">
        Verifying isolated admin session...
      </div>
    );
  }

  const allowedNav = NAV_ITEMS.filter((item) => can(item.permission));
  const isRouteActive = (href: string) => {
    if (href === '/') return pathname === '/';
    return pathname === href || pathname.startsWith(`${href}/`);
  };

  return (
    <div className="min-h-screen flex bg-[#F7F6F2] text-[#0E0F12]">
      {/* Desktop Sidebar */}
      <aside
        aria-label="Admin sidebar navigation"
        className={`hidden lg:flex flex-col justify-between bg-[#0E0F12] text-white shrink-0 transition-all duration-150 no-print ${
          collapsed ? 'w-[68px]' : 'w-[240px]'
        }`}
      >
        <div>
          <div className="h-14 px-4 border-b border-white/10 flex items-center justify-between gap-2">
            {!collapsed && (
              <Link href="/" className="font-display font-bold tracking-[0.16em] text-sm text-white truncate">
                TRAK ADMIN
              </Link>
            )}
            <button
              type="button"
              onClick={() => setCollapsed((v) => !v)}
              aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              className="min-w-9 min-h-9 inline-flex items-center justify-center text-[#ECEAE4]/80 hover:text-white hover:bg-white/10 ml-auto"
            >
              {collapsed ? <PanelLeftOpen className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
            </button>
          </div>

          <nav aria-label="Primary sections" className="p-2.5 space-y-1">
            {allowedNav.map((item) => {
              const active = isRouteActive(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  title={collapsed ? item.label : undefined}
                  aria-current={active ? 'page' : undefined}
                  className={`min-h-10 px-3 flex items-center gap-3 text-xs font-medium transition-colors ${
                    active
                      ? 'bg-[#C8F000] text-[#0E0F12] font-semibold'
                      : 'text-[#ECEAE4]/85 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  {item.icon}
                  {!collapsed && <span className="truncate">{item.label}</span>}
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="p-3 border-t border-white/10 space-y-2.5 text-xs">
          {!collapsed && (
            <div className="space-y-1 px-1">
              <p className="font-mono text-[10px] uppercase tracking-wider text-[#C8F000]">
                {admin.role}
              </p>
              <p className="text-[#ECEAE4]/85 truncate">{admin.email}</p>
            </div>
          )}
          <div className={`flex ${collapsed ? 'flex-col' : 'flex-row'} gap-1.5`}>
            <a
              href={process.env.NEXT_PUBLIC_STOREFRONT_URL || '/'}
              title="Open Storefront"
              className="flex-1 min-h-9 px-2.5 border border-white/20 text-[#ECEAE4] inline-flex items-center justify-center gap-1.5 hover:bg-white/10"
            >
              <ExternalLink className="w-3.5 h-3.5 shrink-0" />
              {!collapsed && <span>Storefront</span>}
            </a>
            <button
              type="button"
              onClick={() => void logout()}
              aria-label="Sign out"
              title="Sign out"
              className="min-h-9 px-2.5 border border-white/20 text-[#ECEAE4] inline-flex items-center justify-center hover:bg-white/10"
            >
              <LogOut className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile Navigation Drawer */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden flex bg-[#0E0F12]/60 no-print"
          role="presentation"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setMobileOpen(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Mobile navigation"
            className="w-72 bg-[#0E0F12] text-white h-full flex flex-col justify-between"
          >
            <div>
              <div className="h-14 px-4 border-b border-white/10 flex items-center justify-between">
                <span className="font-display font-bold tracking-[0.16em] text-sm">TRAK ADMIN</span>
                <button
                  type="button"
                  onClick={() => setMobileOpen(false)}
                  aria-label="Close navigation menu"
                  className="min-w-11 min-h-11 inline-flex items-center justify-center text-white"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <nav className="p-3 space-y-1">
                {allowedNav.map((item) => {
                  const active = isRouteActive(item.href);
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setMobileOpen(false)}
                      className={`min-h-11 px-3 flex items-center gap-3 text-xs font-medium ${
                        active
                          ? 'bg-[#C8F000] text-[#0E0F12] font-semibold'
                          : 'text-[#ECEAE4]/85 hover:bg-white/10'
                      }`}
                    >
                      {item.icon}
                      <span>{item.label}</span>
                    </Link>
                  );
                })}
              </nav>
            </div>
            <div className="p-4 border-t border-white/10 space-y-2 text-xs">
              <p className="font-mono text-[10px] text-[#C8F000]">{admin.role}</p>
              <p className="text-[#ECEAE4]/80 truncate">{admin.email}</p>
              <div className="flex gap-2 pt-1">
                <a
                  href={process.env.NEXT_PUBLIC_STOREFRONT_URL || '/'}
                  className="flex-1 min-h-11 px-3 border border-white/20 inline-flex items-center justify-center gap-1.5"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Storefront</span>
                </a>
                <button
                  type="button"
                  onClick={() => void logout()}
                  className="min-h-11 px-4 border border-white/20 inline-flex items-center justify-center gap-1.5"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Logout</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-14 bg-white border-b border-[#E2DFD7] px-4 lg:px-6 flex items-center justify-between gap-3 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden min-w-11 min-h-11 -ml-2 inline-flex items-center justify-center text-[#0E0F12]"
            >
              <Menu className="w-5 h-5" />
            </button>
            <Breadcrumbs items={breadcrumbs} />
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              aria-label="Global search orders and products"
              className="min-h-10 px-3 bg-[#F7F6F2] border border-[#E2DFD7] text-xs text-[#575A63] inline-flex items-center gap-2 hover:border-[#0E0F12] hover:text-[#0E0F12]"
            >
              <Search className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Search orders or products...</span>
              <span className="font-mono text-[10px] px-1.5 py-0.5 bg-white border border-[#E2DFD7] hidden md:inline">
                ⌘K
              </span>
            </button>

            {can('demo:reset') && (
              <button
                type="button"
                onClick={() => setResetOpen(true)}
                className="min-h-10 px-3 border border-[#E2DFD7] bg-white text-xs font-semibold text-[#0E0F12] inline-flex items-center gap-1.5 hover:bg-[#ECEAE4]"
              >
                <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">Reset Demo Data</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => void logout()}
              aria-label="Sign out"
              className="lg:hidden min-w-11 min-h-11 inline-flex items-center justify-center border border-[#E2DFD7]"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* Visible Demo Notice Banner */}
        <div
          role="note"
          className="bg-[#ECEAE4] border-b border-[#E2DFD7] px-4 lg:px-6 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#0E0F12] no-print"
        >
          <div className="flex items-center gap-2 font-medium">
            <ShieldAlert className="w-3.5 h-3.5 text-[#575A63] shrink-0" aria-hidden="true" />
            <span>Demo admin, data resets automatically</span>
            {admin.role === 'DEMO_ADMIN' && (
              <span className="text-[#575A63]">
                · Read/preview active; destructive actions and &gt;1 MB uploads disabled for DEMO_ADMIN.
              </span>
            )}
          </div>
          <span className="font-mono text-[10px] text-[#575A63]">
            Signed in as <strong className="text-[#0E0F12]">{admin.name}</strong> ({admin.role})
          </span>
        </div>

        <main id="admin-main-content" className="p-4 lg:p-6 flex-1 min-w-0">
          {requiredPermission && !can(requiredPermission) ? (
            <PermissionDenied role={admin.role} requiredPermission={requiredPermission} />
          ) : (
            children
          )}
        </main>
      </div>

      {/* Global Command Search Modal */}
      <Dialog
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        title="Global Order & Product Search"
        subtitle="Jump directly to any order number, customer, SKU, or shoe silhouette."
        size="md"
      >
        <div className="space-y-4">
          <input
            type="search"
            autoFocus
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Type e.g. TRK-2026-1001, Apex, Karachi, or customer email..."
            aria-label="Global search query"
            className="w-full min-h-11 px-3 text-sm border border-[#0E0F12] focus:outline-none"
          />

          {searchLoading && (
            <p className="text-xs font-mono text-[#575A63]">Searching live catalog and ledger...</p>
          )}

          {!searchLoading && searchQuery.trim().length >= 2 && (
            <div className="space-y-4">
              {can('orders:read') && (
                <div className="space-y-1.5">
                  <p className="text-[11px] font-mono uppercase text-[#575A63]">
                    Orders ({orderMatches.length})
                  </p>
                  {orderMatches.length === 0 ? (
                    <p className="text-xs text-[#575A63]">No matching orders</p>
                  ) : (
                    <div className="divide-y divide-[#ECEAE4] border border-[#E2DFD7]">
                      {orderMatches.map((o) => (
                        <Link
                          key={o.id}
                          href={`/orders/${o.id}`}
                          onClick={() => setSearchOpen(false)}
                          className="p-2.5 flex items-center justify-between gap-3 hover:bg-[#F7F6F2] text-xs"
                        >
                          <div>
                            <span className="font-mono font-semibold text-[#0E0F12]">
                              {o.orderNumber}
                            </span>
                            <span className="ml-2 text-[#575A63]">
                              {o.shippingAddress.fullName} · {o.shippingAddress.city}
                            </span>
                          </div>
                          <div className="flex items-center gap-2">
                            <span className="font-mono tabular-nums">{formatPKR(o.totalPaisa)}</span>
                            <StatusPill value={o.fulfillmentStatus} />
                          </div>
                        </Link>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {can('products:read') && (
                <div className="space-y-1.5">
                  <p className="text-[11px] font-mono uppercase text-[#575A63]">
                    Products ({productMatches.length})
                  </p>
                  {productMatches.length === 0 ? (
                    <p className="text-xs text-[#575A63]">No matching products</p>
                  ) : (
                    <div className="divide-y divide-[#ECEAE4] border border-[#E2DFD7]">
                      {productMatches.map((p) => (
                        <Link
                          key={p.id}
                          href={`/products/${p.id}`}
                          onClick={() => setSearchOpen(false)}
                          className="p-2.5 flex items-center justify-between gap-3 hover:bg-[#F7F6F2] text-xs"
                        >
                          <div>
                            <span className="font-semibold text-[#0E0F12]">{p.title}</span>
                            <span className="ml-2 font-mono text-[11px] text-[#575A63]">
                              {p.slug}
                            </span>
                          </div>
                          <div className="flex items-center gap-2">
                            <span className="font-mono tabular-nums">{formatPKR(p.pricePaisa)}</span>
                            <StatusPill value={p.status} />
                          </div>
                        </Link>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </Dialog>

      {/* Owner-only Demo Reset Confirmation */}
      <ConfirmDialog
        open={resetOpen}
        onClose={() => setResetOpen(false)}
        onConfirm={handleDemoReset}
        title="Reset Demo Database (Owner Only)"
        description="This wipes all demo edits, custom products, orders, and stock adjustments and restores the pristine seed exhibition dataset across Storefront and Admin."
        confirmLabel="Restore Pristine Dataset"
        requireTextMatch="RESET"
        busy={resetBusy}
      />
    </div>
  );
}

'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { LogOut, MapPin, Package, Plus, Trash2 } from 'lucide-react';
import { PAKISTAN_PROVINCES, formatPKR } from '@trak/shared';
import { apiFetch } from '@/lib/api';
import type { CustomerUser, ProductDTO } from '@/lib/types';
import { useStore } from '@/components/StoreProvider';

interface OrderSummary {
  id: string;
  orderNumber: string;
  fulfillmentStatus: string;
  paymentStatus: string;
  totalPaisa: number;
  createdAt: string;
  items: Array<{ title: string; sizeEu: number; quantity: number }>;
}

export default function AccountPage() {
  const { user, accessToken, authReady, loginCustomer, logoutCustomer, refreshUser, notify } =
    useStore();

  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [phone, setPhone] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [orders, setOrders] = useState<OrderSummary[]>([]);
  const [wishlist, setWishlist] = useState<ProductDTO[]>([]);

  // New Address Form
  const [showAddrForm, setShowAddrForm] = useState(false);
  const [addrCity, setAddrCity] = useState('Karachi');
  const [addrProvince, setAddrProvince] = useState('Sindh');
  const [addrArea, setAddrArea] = useState('');
  const [addrPhone, setAddrPhone] = useState('');

  useEffect(() => {
    if (!accessToken) return;
    Promise.all([
      apiFetch<{ orders: OrderSummary[] }>('/orders', { token: accessToken }),
      apiFetch<{ products: ProductDTO[] }>('/wishlist', { token: accessToken }),
    ])
      .then(([ord, wl]) => {
        setOrders(ord.orders);
        setWishlist(wl.products);
      })
      .catch(() => {});
  }, [accessToken]);

  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const endpoint = mode === 'login' ? '/auth/login' : '/auth/register';
      const body =
        mode === 'login'
          ? { email, password }
          : { name, email, password, phone: phone || undefined };
      const res = await apiFetch<{ accessToken: string; user: CustomerUser }>(endpoint, {
        method: 'POST',
        body: JSON.stringify(body),
      });
      await loginCustomer(res.accessToken, res.user);
      notify(`Welcome, ${res.user.name}`, 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Authentication failed', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const prefillDemoCustomer = () => {
    setMode('login');
    setEmail('ayesha@trak.demo');
    setPassword('TrakUser2026!');
  };

  const handleAddAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accessToken || !user) return;
    try {
      await apiFetch('/auth/addresses', {
        method: 'POST',
        token: accessToken,
        body: JSON.stringify({
          fullName: user.name,
          phone: addrPhone || user.phone || '03001234567',
          province: addrProvince,
          city: addrCity,
          area: addrArea,
        }),
      });
      await refreshUser();
      setShowAddrForm(false);
      setAddrArea('');
      notify('Address saved', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not save address', 'error');
    }
  };

  const handleDeleteAddress = async (addressId: string) => {
    if (!accessToken) return;
    await apiFetch(`/auth/addresses/${addressId}`, {
      method: 'DELETE',
      token: accessToken,
    });
    await refreshUser();
  };

  if (!authReady) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-16">
        <div className="h-48 bg-white border border-black/10 animate-pulse" />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="max-w-md mx-auto px-4 py-16 space-y-6">
        <div className="space-y-1">
          <p className="text-xs font-medium text-[#575A63]">TRAK Member Portal</p>
          <h1 className="font-display text-3xl font-bold">
            {mode === 'login' ? 'Sign In' : 'Create Account'}
          </h1>
          <p className="text-sm text-[#575A63]">
            Sign in to merge your guest bag, track past orders, and manage saved Pakistani addresses.
          </p>
        </div>

        <div className="bg-[#ECEAE4] border border-black/10 p-4 flex items-center justify-between gap-3 text-xs">
          <div>
            <p className="font-semibold text-[#0E0F12]">Demo Customer Credentials</p>
            <p className="font-mono text-[#575A63]">ayesha@trak.demo / TrakUser2026!</p>
          </div>
          <button
            type="button"
            onClick={prefillDemoCustomer}
            className="min-h-9 px-3 bg-[#0E0F12] text-white font-semibold shrink-0"
          >
            Prefill
          </button>
        </div>

        <form onSubmit={handleAuth} className="bg-white border border-black/10 p-6 space-y-4">
          {mode === 'register' && (
            <>
              <div>
                <label htmlFor="acct-name" className="block text-xs font-medium text-[#575A63] mb-1">Full Name</label>
                <input
                  id="acct-name"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full min-h-11 px-3 border border-black/15 text-sm"
                />
              </div>
              <div>
                <label htmlFor="acct-phone" className="block text-xs font-medium text-[#575A63] mb-1">
                  Mobile (+92 / 03XX, optional)
                </label>
                <input
                  id="acct-phone"
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="03001234567"
                  className="w-full min-h-11 px-3 border border-black/15 text-sm font-mono"
                />
              </div>
            </>
          )}
          <div>
            <label htmlFor="acct-email" className="block text-xs font-medium text-[#575A63] mb-1">Email</label>
            <input
              id="acct-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full min-h-11 px-3 border border-black/15 text-sm"
            />
          </div>
          <div>
            <label htmlFor="acct-password" className="block text-xs font-medium text-[#575A63] mb-1">Password</label>
            <input
              id="acct-password"
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full min-h-11 px-3 border border-black/15 text-sm"
            />
          </div>
          <button
            type="submit"
            disabled={submitting}
            className="w-full min-h-11 bg-[#0E0F12] text-white text-xs font-semibold"
          >
            {submitting
              ? 'Authenticating...'
              : mode === 'login'
                ? 'Sign In & Merge Bag'
                : 'Create Account'}
          </button>
          <button
            type="button"
            onClick={() => setMode((m) => (m === 'login' ? 'register' : 'login'))}
            className="w-full text-xs text-[#575A63] hover:text-[#0E0F12]"
          >
            {mode === 'login'
              ? 'New to TRAK? Create an account'
              : 'Already have an account? Sign in'}
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="max-w-[1440px] mx-auto px-4 md:px-8 py-12 space-y-10">
      <div className="border-b border-black/10 pb-6 flex items-center justify-between gap-4">
        <div>
          <p className="text-xs text-[#575A63]">Member Profile</p>
          <h1 className="font-display text-3xl font-bold">{user.name}</h1>
          <p className="text-sm text-[#575A63]">{user.email}</p>
        </div>
        <button
          type="button"
          onClick={() => void logoutCustomer()}
          className="min-h-11 px-4 border border-black/20 text-xs font-semibold inline-flex items-center gap-2 hover:bg-black/5"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>Sign Out</span>
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Order History */}
        <section className="lg:col-span-7 space-y-4">
          <h2 className="font-display text-xl font-semibold flex items-center gap-2">
            <Package className="w-4 h-4" />
            <span>Order History ({orders.length})</span>
          </h2>
          {orders.length === 0 ? (
            <div className="bg-white border border-black/10 p-6 text-sm text-[#575A63]">
              No orders recorded yet.
            </div>
          ) : (
            <div className="space-y-3">
              {orders.map((ord) => (
                <div
                  key={ord.id}
                  className="bg-white border border-black/10 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="space-y-1">
                    <p className="font-mono text-sm font-bold">{ord.orderNumber}</p>
                    <p className="text-xs text-[#575A63]">
                      {ord.items.map((i) => `${i.title} (EU ${i.sizeEu})`).join(', ')}
                    </p>
                    <p className="text-xs text-[#575A63]">
                      {ord.fulfillmentStatus} · Payment {ord.paymentStatus}
                    </p>
                  </div>
                  <div className="flex items-center gap-4 tabular-nums">
                    <span className="font-mono text-sm font-semibold">
                      {formatPKR(ord.totalPaisa)}
                    </span>
                    <Link
                      href={`/track?order=${encodeURIComponent(ord.orderNumber)}`}
                      className="min-h-9 px-3 border border-black/20 text-xs font-semibold inline-flex items-center"
                    >
                      Track
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Saved Addresses & Wishlist */}
        <section className="lg:col-span-5 space-y-8">
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-xl font-semibold flex items-center gap-2">
                <MapPin className="w-4 h-4" />
                <span>Saved Addresses</span>
              </h2>
              <button
                type="button"
                onClick={() => setShowAddrForm((v) => !v)}
                className="min-h-9 px-3 border border-black/20 text-xs font-semibold inline-flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add</span>
              </button>
            </div>

            {showAddrForm && (
              <form onSubmit={handleAddAddress} className="bg-white border border-black/10 p-4 space-y-3">
                <select
                  aria-label="Province"
                  value={addrProvince}
                  onChange={(e) => setAddrProvince(e.target.value)}
                  className="w-full min-h-10 px-3 border border-black/15 text-xs bg-white"
                >
                  {PAKISTAN_PROVINCES.map((p) => (
                    <option key={p} value={p}>{p}</option>
                  ))}
                </select>
                <input
                  type="text"
                  aria-label="City"
                  required
                  value={addrCity}
                  onChange={(e) => setAddrCity(e.target.value)}
                  placeholder="City"
                  className="w-full min-h-10 px-3 border border-black/15 text-xs"
                />
                <input
                  type="text"
                  aria-label="Area, block, or sector"
                  required
                  value={addrArea}
                  onChange={(e) => setAddrArea(e.target.value)}
                  placeholder="Area / Block / Sector"
                  className="w-full min-h-10 px-3 border border-black/15 text-xs"
                />
                <input
                  type="tel"
                  aria-label="Mobile number"
                  required
                  value={addrPhone}
                  onChange={(e) => setAddrPhone(e.target.value)}
                  placeholder="03001234567"
                  className="w-full min-h-10 px-3 border border-black/15 text-xs font-mono"
                />
                <button
                  type="submit"
                  className="min-h-10 px-4 bg-[#0E0F12] text-white text-xs font-semibold"
                >
                  Save Address
                </button>
              </form>
            )}

            <div className="space-y-3">
              {user.savedAddresses.map((addr) => (
                <div
                  key={addr._id || addr.area}
                  className="bg-white border border-black/10 p-4 flex items-start justify-between gap-3 text-xs"
                >
                  <div className="space-y-1">
                    <p className="font-semibold text-[#0E0F12]">
                      {addr.city}, {addr.province}
                    </p>
                    <p className="text-[#575A63]">{addr.area}</p>
                    <p className="font-mono text-[#575A63]">{addr.phone}</p>
                  </div>
                  {addr._id && (
                    <button
                      type="button"
                      onClick={() => void handleDeleteAddress(addr._id!)}
                      aria-label="Delete address"
                      className="p-1.5 text-[#575A63] hover:text-[#D94E28]"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-4">
            <h2 className="font-display text-xl font-semibold">Wishlist ({wishlist.length})</h2>
            {wishlist.length === 0 ? (
              <p className="text-xs text-[#575A63]">No saved silhouettes yet.</p>
            ) : (
              <div className="space-y-2">
                {wishlist.map((p) => (
                  <Link
                    key={p.id}
                    href={`/products/${p.slug}`}
                    className="flex items-center gap-3 bg-white border border-black/10 p-3 hover:border-black/30"
                  >
                    <div className="relative w-12 h-12 bg-[#ECEAE4] shrink-0">
                      <Image
                        src={p.images[0] || '/images/editorial/hero-kinetic-asphalt.jpg'}
                        alt={p.title}
                        fill
                        className="object-cover"
                        sizes="48px"
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-semibold truncate">{p.title}</p>
                      <p className="text-xs font-mono tabular-nums text-[#575A63]">
                        {formatPKR(p.pricePaisa)}
                      </p>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}

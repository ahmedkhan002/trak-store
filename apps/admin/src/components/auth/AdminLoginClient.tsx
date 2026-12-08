'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Lock, ShieldCheck } from 'lucide-react';
import { loginSchema } from '@trak/shared';
import { useAdminAuth } from '@/components/AdminAuthProvider';
import type { AdminSession } from '@/components/AdminTypes';
import { FormField, inputBaseClass } from '@/components/ui/FormField';
import { adminFetch, AdminApiError } from '@/lib/adminApi';

export interface DevAccountPreset {
  role: string;
  email: string;
  pass: string;
  note: string;
}

export function AdminLoginClient({
  publicDemoMode,
  returnTo,
  devAccounts = [],
}: {
  publicDemoMode: boolean;
  returnTo: string;
  devAccounts?: DevAccountPreset[];
}) {
  const router = useRouter();
  const { admin, token, booting, setSession, notify } = useAdminAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState<{ email?: string; password?: string }>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!booting && admin && token) {
      router.replace(returnTo);
    }
  }, [booting, admin, token, returnTo, router]);

  const performLogin = async (values: { email: string; password: string }) => {
    setServerError(null);
    setSubmitting(true);
    try {
      const res = await adminFetch<{ accessToken: string; admin: AdminSession }>(
        '/admin/auth/login',
        {
          method: 'POST',
          body: JSON.stringify(values),
        }
      );
      setSession(res.accessToken, res.admin);
      notify(`Signed in as ${res.admin.name} (${res.admin.role})`, 'success');
      router.replace(returnTo);
    } catch (err) {
      if (err instanceof AdminApiError) {
        setServerError(err.message);
      } else {
        setServerError('Unable to sign in right now. Please try again.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = loginSchema.safeParse({ email, password });
    if (!parsed.success) {
      const flat = parsed.error.flatten().fieldErrors;
      setFieldErrors({
        email: flat.email?.[0],
        password: flat.password?.[0],
      });
      return;
    }
    setFieldErrors({});
    await performLogin(parsed.data);
  };

  const handleDemoAdminLogin = async () => {
    setServerError(null);
    setFieldErrors({});
    setSubmitting(true);
    try {
      const res = await adminFetch<{ accessToken: string; admin: AdminSession }>(
        '/admin/auth/demo-login',
        { method: 'POST' }
      );
      setSession(res.accessToken, res.admin);
      notify(`Signed in as ${res.admin.name} (${res.admin.role})`, 'success');
      router.replace(returnTo);
    } catch (err) {
      if (err instanceof AdminApiError) {
        setServerError(err.message);
      } else {
        setServerError('Unable to start Demo Admin session. Please try again.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main
      id="admin-main-content"
      className="min-h-screen bg-[#F7F6F2] text-[#0E0F12] flex items-center justify-center p-4 sm:p-6"
    >
      <div className="w-full max-w-4xl grid grid-cols-1 lg:grid-cols-5 border border-[#0E0F12] bg-white">
        {/* Left Auth Form */}
        <div className="lg:col-span-3 p-6 sm:p-8 space-y-6">
          <div className="space-y-2 border-b border-[#ECEAE4] pb-5">
            <div className="flex items-center justify-between gap-2">
              <span className="font-display font-bold tracking-[0.18em] text-xs uppercase text-[#0E0F12]">
                TRAK OPERATIONS PORTAL
              </span>
              <span className="font-mono text-[10px] px-2 py-0.5 bg-[#ECEAE4] text-[#0E0F12] border border-[#D5D1C7]">
                ISOLATED REALM
              </span>
            </div>
            <h1 className="font-display text-2xl font-bold tracking-tight text-[#0E0F12]">
              Admin Sign In
            </h1>
            <p className="text-xs text-[#575A63] leading-relaxed">
              Separate authentication realm with httpOnly refresh cookies and RBAC permission guards.
              Demo environment — data resets automatically.
            </p>
          </div>

          {serverError && (
            <div
              role="alert"
              className="bg-[#FEF2F2] border border-[#FECACA] px-3.5 py-2.5 text-xs text-[#991B1B]"
            >
              {serverError}
            </div>
          )}

          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4" noValidate>
            <FormField id="login-email" label="Staff Email" required error={fieldErrors.email}>
              <input
                id="login-email"
                type="email"
                autoComplete="username"
                placeholder="staff@trak.demo"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className={inputBaseClass}
              />
            </FormField>

            <FormField id="login-password" label="Password" required error={fieldErrors.password}>
              <input
                id="login-password"
                type="password"
                autoComplete="current-password"
                placeholder="••••••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className={inputBaseClass}
              />
            </FormField>

            <div className="pt-1 flex flex-col sm:flex-row gap-2.5">
              <button
                type="submit"
                disabled={submitting}
                className="flex-1 min-h-11 px-4 bg-[#0E0F12] text-white text-xs font-semibold inline-flex items-center justify-center gap-2 hover:bg-[#23262E] disabled:opacity-50"
              >
                <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{submitting ? 'Authenticating...' : 'Sign In to Console'}</span>
              </button>

              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleDemoAdminLogin()}
                className="min-h-11 px-4 bg-[#C8F000] text-[#0E0F12] border border-[#0E0F12] text-xs font-bold inline-flex items-center justify-center gap-2 hover:bg-[#b8dc00] disabled:opacity-50"
              >
                <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                <span>Log in as Demo Admin</span>
              </button>
            </div>
          </form>
        </div>

        {/* Right Access Panel */}
        <aside className="lg:col-span-2 bg-[#0E0F12] text-white p-6 sm:p-7 flex flex-col justify-between space-y-5">
          {publicDemoMode ? (
            <div className="space-y-4">
              <div>
                <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#C8F000]">
                  Public Demo Mode Active
                </p>
                <h2 className="font-display text-sm font-bold mt-1">
                  Safe Portfolio Reviewer Access
                </h2>
                <p className="text-[11px] text-[#ECEAE4]/80 mt-2 leading-relaxed">
                  Use the one-click <strong>Log in as Demo Admin</strong> button to explore
                  dashboards, catalog workflows, order states, and audit logs safely.
                </p>
              </div>

              <div className="border border-white/15 p-3.5 space-y-2 text-[11px] text-[#ECEAE4]/85">
                <p className="font-mono text-[10px] uppercase tracking-wider text-[#C8F000]">
                  Active Reviewer Guardrails
                </p>
                <ul className="space-y-1.5 list-disc pl-4">
                  <li>Destructive deletes, order cancellations, and refunds are disabled.</li>
                  <li>Owner-only database reset is blocked (`403 Forbidden`).</li>
                  <li>Media uploads are capped at 1 MB with magic-byte validation.</li>
                  <li>Privileged role credentials are hidden from the UI (documented in README).</li>
                </ul>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div>
                <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#C8F000]">
                  Portfolio Reviewer Access
                </p>
                <h2 className="font-display text-sm font-bold mt-1">
                  Seeded Role-Based Accounts
                </h2>
                <p className="text-[11px] text-[#ECEAE4]/75 mt-1 leading-relaxed">
                  Click any account below to prefill credentials and inspect different RBAC scopes.
                </p>
              </div>

              <div className="divide-y divide-white/10 border border-white/15">
                {devAccounts.map((acc) => (
                  <button
                    key={acc.email}
                    type="button"
                    onClick={() => {
                      setEmail(acc.email);
                      setPassword(acc.pass);
                      setServerError(null);
                      setFieldErrors({});
                    }}
                    className="w-full p-2.5 text-left hover:bg-white/10 transition-colors"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[11px] font-semibold text-[#C8F000]">
                        {acc.role}
                      </span>
                      <span className="font-mono text-[10px] text-[#ECEAE4]/70">{acc.email}</span>
                    </div>
                    <p className="text-[11px] text-[#ECEAE4]/80 mt-0.5">{acc.note}</p>
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="pt-3 border-t border-white/10 flex items-center justify-between text-[11px] text-[#ECEAE4]/75">
            <span>Demo project, no real orders</span>
            <a
              href={process.env.NEXT_PUBLIC_STOREFRONT_URL || '/'}
              className="underline hover:text-white"
            >
              Return to Storefront
            </a>
          </div>
        </aside>
      </div>
    </main>
  );
}

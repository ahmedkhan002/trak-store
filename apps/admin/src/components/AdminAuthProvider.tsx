'use client';

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { hasPermission, type AdminPermission } from '@trak/shared';
import { adminFetch, AdminApiError } from '@/lib/adminApi';
import type { AdminSession } from './AdminTypes';
import { ToastViewport, type ToastItem } from './ui/Toast';

interface AdminAuthContextValue {
  token: string | null;
  admin: AdminSession | null;
  booting: boolean;
  isDemoAdmin: boolean;
  can: (permission: AdminPermission) => boolean;
  setSession: (token: string, admin: AdminSession) => void;
  clearSession: () => void;
  logout: () => Promise<void>;
  apiFetch: <T>(path: string, options?: RequestInit & { timeoutMs?: number }) => Promise<T>;
  notify: (message: string, tone?: 'success' | 'error' | 'info') => void;
}

const AdminAuthContext = createContext<AdminAuthContextValue | null>(null);

export function AdminAuthProvider({ children }: { children: React.ReactNode }) {
  const [token, setToken] = useState<string | null>(null);
  const [admin, setAdmin] = useState<AdminSession | null>(null);
  const [booting, setBooting] = useState(true);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const tokenRef = useRef<string | null>(null);
  const refreshPromiseRef = useRef<Promise<string | null> | null>(null);
  const router = useRouter();
  const pathname = usePathname();

  const notify = useCallback(
    (message: string, tone: 'success' | 'error' | 'info' = 'success') => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev.slice(-3), { id, message, tone }]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4200);
    },
    []
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const setSession = useCallback((nextToken: string, nextAdmin: AdminSession) => {
    tokenRef.current = nextToken;
    setToken(nextToken);
    setAdmin(nextAdmin);
  }, []);

  const clearSession = useCallback(() => {
    tokenRef.current = null;
    setToken(null);
    setAdmin(null);
  }, []);

  const refreshSession = useCallback(async (): Promise<string | null> => {
    if (refreshPromiseRef.current) {
      return refreshPromiseRef.current;
    }
    const p = (async () => {
      try {
        const res = await adminFetch<{ accessToken: string; admin: AdminSession }>(
          '/admin/auth/refresh',
          { method: 'POST' }
        );
        tokenRef.current = res.accessToken;
        setToken(res.accessToken);
        setAdmin(res.admin);
        return res.accessToken;
      } catch {
        tokenRef.current = null;
        setToken(null);
        setAdmin(null);
        return null;
      } finally {
        refreshPromiseRef.current = null;
      }
    })();
    refreshPromiseRef.current = p;
    return p;
  }, []);

  useEffect(() => {
    if (pathname === '/login') {
      setBooting(false);
      return;
    }
    let active = true;
    void refreshSession().finally(() => {
      if (active) setBooting(false);
    });
    return () => {
      active = false;
    };
  }, [pathname, refreshSession]);

  const redirectToLogin = useCallback(() => {
    if (pathname === '/login') return;
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('trak:admin-session-expired'));
    }
    const qs = typeof window !== 'undefined' ? window.location.search : '';
    const target = `${pathname || '/'}${qs}`;
    router.replace(`/login?returnTo=${encodeURIComponent(target)}`);
  }, [pathname, router]);

  const apiFetch = useCallback(
    async <T,>(
      path: string,
      options: RequestInit & { timeoutMs?: number } = {}
    ): Promise<T> => {
      let currentToken = tokenRef.current;
      try {
        return await adminFetch<T>(path, { ...options, token: currentToken });
      } catch (err) {
        if (err instanceof AdminApiError && err.status === 401) {
          const fresh = await refreshSession();
          if (fresh) {
            currentToken = fresh;
            return await adminFetch<T>(path, { ...options, token: currentToken });
          }
          redirectToLogin();
        }
        throw err;
      }
    },
    [refreshSession, redirectToLogin]
  );

  const logout = useCallback(async () => {
    try {
      await adminFetch('/admin/auth/logout', { method: 'POST', token: tokenRef.current });
    } catch {
      // ignore
    }
    clearSession();
    router.replace('/login');
  }, [clearSession, router]);

  const can = useCallback(
    (permission: AdminPermission) => {
      if (!admin) return false;
      return hasPermission(admin.role, permission);
    },
    [admin]
  );

  return (
    <AdminAuthContext.Provider
      value={{
        token,
        admin,
        booting,
        isDemoAdmin: admin?.role === 'DEMO_ADMIN',
        can,
        setSession,
        clearSession,
        logout,
        apiFetch,
        notify,
      }}
    >
      {children}
      <ToastViewport toasts={toasts} onDismiss={dismissToast} />
    </AdminAuthContext.Provider>
  );
}

export function useAdminAuth() {
  const ctx = useContext(AdminAuthContext);
  if (!ctx) throw new Error('useAdminAuth must be used inside AdminAuthProvider');
  return ctx;
}

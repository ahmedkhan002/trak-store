'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { ShieldAlert } from 'lucide-react';
import { ADMIN_ROLES, type AdminRole } from '@trak/shared';
import { useAdminAuth } from '@/components/AdminAuthProvider';
import { AdminShell } from '@/components/AdminShell';
import type { AdminStaffMember } from '@/components/AdminTypes';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { Select } from '@/components/ui/Select';
import { StatusPill } from '@/components/ui/StatusPill';

export default function AdminStaffPage() {
  const { apiFetch, token, admin, can, notify } = useAdminAuth();
  const canDemoReset = can('demo:reset');

  const [staff, setStaff] = useState<AdminStaffMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [resetOpen, setResetOpen] = useState(false);
  const [resetBusy, setResetBusy] = useState(false);

  const loadStaff = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try {
      const res = await apiFetch<{ staff: AdminStaffMember[] }>('/admin/staff');
      setStaff(res.staff || []);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to load staff roster', 'error');
    } finally {
      setLoading(false);
    }
  }, [token, apiFetch, notify]);

  useEffect(() => {
    void loadStaff();
  }, [loadStaff]);

  const updateMember = async (
    member: AdminStaffMember,
    patch: { role?: AdminRole; isActive?: boolean }
  ) => {
    setBusyId(member.id);
    try {
      await apiFetch(`/admin/staff/${member.id}`, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      });
      notify(`Updated ${member.email}`, 'success');
      await loadStaff();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to update staff account', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleDemoReset = async () => {
    setResetBusy(true);
    try {
      await apiFetch('/admin/demo/reset', { method: 'POST' });
      notify('Full demo dataset restored cleanly.', 'success');
      setResetOpen(false);
      await loadStaff();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Demo reset failed', 'error');
    } finally {
      setResetBusy(false);
    }
  };

  return (
    <AdminShell
      breadcrumbs={[{ label: 'Dashboard', href: '/' }, { label: 'Staff & Security' }]}
      requiredPermission="staff:manage"
    >
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-display text-xl sm:text-2xl font-bold text-[#0E0F12]">
              Staff Accounts, Roles & Security
            </h1>
            <p className="text-xs text-[#575A63]">
              Manage RBAC permissions, deactivate accounts with immediate refresh-token revocation, and run owner maintenance.
            </p>
          </div>

          {canDemoReset && (
            <button
              type="button"
              onClick={() => setResetOpen(true)}
              className="min-h-10 px-4 bg-[#B53816] text-white text-xs font-semibold hover:bg-[#962D10]"
            >
              Reset Demo Database (Owner Only)
            </button>
          )}
        </div>

        <div
          role="note"
          className="bg-[#ECEAE4] border border-[#C9C4B8] p-4 flex items-start gap-3 text-xs text-[#0E0F12]"
        >
          <ShieldAlert className="w-4 h-4 text-[#575A63] shrink-0 mt-0.5" aria-hidden="true" />
          <div className="space-y-1">
            <p className="font-semibold">
              Security Architecture Note: Two-Factor Authentication (2FA) Omitted
            </p>
            <p className="text-[#575A63] leading-relaxed">
              The TRAK Express API currently uses Argon2id verification, short-lived Bearer tokens,
              CSRF header checks, and isolated httpOnly SameSite refresh cookies without TOTP/2FA
              enrollment endpoints. Therefore 2FA controls are intentionally omitted from this console.
            </p>
          </div>
        </div>

        <div className="bg-white border border-[#E2DFD7] overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-[#ECEAE4]/70 border-b border-[#E2DFD7] text-[#575A63]">
              <tr>
                <th className="py-3 px-4">Staff Member</th>
                <th className="py-3 px-4">Role Assignment</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Account Access</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#ECEAE4]">
              {loading ? (
                <tr>
                  <td colSpan={4} className="py-8 px-4 text-center font-mono text-[#575A63]">
                    Loading staff directory...
                  </td>
                </tr>
              ) : (
                staff.map((m) => {
                  const isSelf = m.id === admin?.id;
                  const busy = busyId === m.id;
                  return (
                    <tr key={m.id}>
                      <td className="py-3 px-4">
                        <p className="font-semibold text-[#0E0F12]">
                          {m.name} {isSelf && <span className="font-mono text-[10px] text-[#575A63]">(You)</span>}
                        </p>
                        <p className="font-mono text-[11px] text-[#575A63]">{m.email}</p>
                      </td>
                      <td className="py-3 px-4 min-w-[200px]">
                        <Select
                          aria-label={`Role for ${m.email}`}
                          disabled={isSelf || busy}
                          value={m.role}
                          onChange={(e) =>
                            void updateMember(m, { role: e.target.value as AdminRole })
                          }
                          options={ADMIN_ROLES.map((r) => ({ value: r, label: r }))}
                        />
                      </td>
                      <td className="py-3 px-4">
                        <StatusPill
                          value={m.isActive ? 'ACTIVE' : 'DISABLED'}
                          label={m.isActive ? 'ACTIVE' : 'DEACTIVATED'}
                        />
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          disabled={isSelf || busy}
                          onClick={() => void updateMember(m, { isActive: !m.isActive })}
                          className={`min-h-9 px-3 text-[11px] font-semibold border disabled:opacity-40 disabled:cursor-not-allowed ${
                            m.isActive
                              ? 'border-[#FECACA] bg-[#FEF2F2] text-[#991B1B] hover:bg-[#FEE2E2]'
                              : 'border-[#A7F3D0] bg-[#ECFDF5] text-[#14532D] hover:bg-[#D1FAE5]'
                          }`}
                        >
                          {isSelf
                            ? 'Active Session'
                            : m.isActive
                              ? 'Deactivate'
                              : 'Reactivate'}
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        <ConfirmDialog
          open={resetOpen}
          onClose={() => setResetOpen(false)}
          onConfirm={handleDemoReset}
          title="Confirm Owner Demo Reset"
          description="Restores all seeded products, variants, historical orders, discounts, and CMS blocks to clean initial state."
          confirmLabel="Execute Full Reset"
          requireTextMatch="RESET"
          busy={resetBusy}
        />
      </div>
    </AdminShell>
  );
}

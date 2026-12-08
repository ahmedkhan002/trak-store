'use client';

import React, { useEffect, useState } from 'react';
import { useFieldArray, useForm, type Resolver } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  PAKISTAN_PROVINCES,
  paisaToPkr,
  pkrToPaisa,
  storeSettingsSchema,
  type StoreSettingsInput,
} from '@trak/shared';
import { useAdminAuth } from '@/components/AdminAuthProvider';
import { AdminShell } from '@/components/AdminShell';
import type { AdminSettings } from '@/components/AdminTypes';
import { FormField, inputBaseClass } from '@/components/ui/FormField';
import { Select } from '@/components/ui/Select';

export default function AdminSettingsPage() {
  const { apiFetch, token, can, notify } = useAdminAuth();
  const canEdit = can('settings:write');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const {
    register,
    control,
    reset,
    watch,
    setValue,
    handleSubmit,
    formState: { errors, isDirty },
  } = useForm<StoreSettingsInput>({
    resolver: zodResolver(storeSettingsSchema) as unknown as Resolver<StoreSettingsInput>,
    defaultValues: {
      storeName: 'TRAK',
      supportEmail: 'studio@trak.demo',
      supportPhone: '+92 300 0000000',
      demoBannerText: 'Demo project, no real orders or payments',
      freeShippingThresholdPaisa: 2500000,
      defaultLowStockThreshold: 4,
      cityRates: [],
    },
  });

  const { fields } = useFieldArray({ control, name: 'cityRates' });
  const watchedFreeThreshold = watch('freeShippingThresholdPaisa');

  useEffect(() => {
    if (!token) return;
    setLoading(true);
    apiFetch<{ settings: AdminSettings }>('/admin/settings')
      .then((res) => {
        reset({
          storeName: res.settings.storeName,
          supportEmail: res.settings.supportEmail,
          supportPhone: res.settings.supportPhone,
          demoBannerText: res.settings.demoBannerText,
          freeShippingThresholdPaisa: res.settings.freeShippingThresholdPaisa,
          defaultLowStockThreshold: res.settings.defaultLowStockThreshold,
          cityRates: res.settings.cityRates,
        });
      })
      .catch((err) => notify(err instanceof Error ? err.message : 'Failed to load settings', 'error'))
      .finally(() => setLoading(false));
  }, [token, apiFetch, reset, notify]);

  const onSubmit = async (values: StoreSettingsInput) => {
    if (!canEdit) return;
    setSaving(true);
    try {
      const res = await apiFetch<{ settings: AdminSettings }>('/admin/settings', {
        method: 'PUT',
        body: JSON.stringify(values),
      });
      reset({
        storeName: res.settings.storeName,
        supportEmail: res.settings.supportEmail,
        supportPhone: res.settings.supportPhone,
        demoBannerText: res.settings.demoBannerText,
        freeShippingThresholdPaisa: res.settings.freeShippingThresholdPaisa,
        defaultLowStockThreshold: res.settings.defaultLowStockThreshold,
        cityRates: res.settings.cityRates,
      });
      notify('Store shipping rates, thresholds, and operational settings saved.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to save settings', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <AdminShell
      breadcrumbs={[{ label: 'Dashboard', href: '/' }, { label: 'Settings' }]}
      requiredPermission="dashboard:read"
    >
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-display text-xl sm:text-2xl font-bold text-[#0E0F12]">
              Store & Courier Settings
            </h1>
            <p className="text-xs text-[#575A63]">
              Configure dynamic PKR free-shipping threshold, default SKU alert limits, and Pakistan city courier tariffs.
            </p>
          </div>
          {!canEdit && (
            <span className="font-mono text-[11px] px-2.5 py-1 bg-[#FEFCE8] border border-[#FDE047] text-[#713F12]">
              READ-ONLY · Requires ADMIN or OWNER (settings:write)
            </span>
          )}
        </div>

        {loading ? (
          <div className="bg-white border border-[#E2DFD7] p-8 text-xs font-mono text-[#575A63]">
            Loading global settings...
          </div>
        ) : (
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">
            <div className="bg-white border border-[#E2DFD7] p-4 sm:p-5 grid grid-cols-1 md:grid-cols-2 gap-4">
              <FormField id="set-name" label="Store Brand Name" required error={errors.storeName?.message}>
                <input
                  id="set-name"
                  disabled={!canEdit}
                  {...register('storeName')}
                  className={inputBaseClass}
                />
              </FormField>

              <FormField
                id="set-email"
                label="Support Email"
                required
                error={errors.supportEmail?.message}
              >
                <input
                  id="set-email"
                  type="email"
                  disabled={!canEdit}
                  {...register('supportEmail')}
                  className={inputBaseClass}
                />
              </FormField>

              <FormField
                id="set-phone"
                label="Support Phone"
                required
                error={errors.supportPhone?.message}
              >
                <input
                  id="set-phone"
                  disabled={!canEdit}
                  {...register('supportPhone')}
                  className={`${inputBaseClass} font-mono`}
                />
              </FormField>

              <FormField
                id="set-demo-banner"
                label="Portfolio Demo Notice Copy"
                required
                error={errors.demoBannerText?.message}
              >
                <input
                  id="set-demo-banner"
                  disabled={!canEdit}
                  {...register('demoBannerText')}
                  className={inputBaseClass}
                />
              </FormField>

              <FormField
                id="set-free-ship"
                label="Free Shipping Threshold (PKR)"
                required
                error={errors.freeShippingThresholdPaisa?.message}
                hint={`Applied dynamically in /api/v1/shipping/quote & checkout (${watchedFreeThreshold} paisa)`}
              >
                <input
                  id="set-free-ship"
                  type="number"
                  min={0}
                  disabled={!canEdit}
                  value={paisaToPkr(watchedFreeThreshold || 0)}
                  onChange={(e) =>
                    setValue(
                      'freeShippingThresholdPaisa',
                      pkrToPaisa(Math.max(0, Number(e.target.value) || 0)),
                      { shouldDirty: true, shouldValidate: true }
                    )
                  }
                  className={`${inputBaseClass} font-mono`}
                />
              </FormField>

              <FormField
                id="set-low-stock"
                label="Default Variant Low-Stock Threshold"
                required
                error={errors.defaultLowStockThreshold?.message}
              >
                <input
                  id="set-low-stock"
                  type="number"
                  min={0}
                  max={500}
                  disabled={!canEdit}
                  {...register('defaultLowStockThreshold', { valueAsNumber: true })}
                  className={`${inputBaseClass} font-mono`}
                />
              </FormField>
            </div>

            <div className="bg-white border border-[#E2DFD7]">
              <div className="px-4 py-3 border-b border-[#E2DFD7] bg-[#F7F6F2]">
                <h2 className="font-display text-sm font-bold text-[#0E0F12]">
                  Pakistan Courier City Tariff Matrix ({fields.length} cities)
                </h2>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left tabular-nums">
                  <thead className="bg-[#ECEAE4]/70 border-b border-[#E2DFD7] text-[#575A63]">
                    <tr>
                      <th className="py-2.5 px-3">City</th>
                      <th className="py-2.5 px-3">Province</th>
                      <th className="py-2.5 px-3">Tariff (PKR)</th>
                      <th className="py-2.5 px-3">ETA</th>
                      <th className="py-2.5 px-3">Courier Partner</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#ECEAE4]">
                    {fields.map((field, index) => (
                      <tr key={field.id}>
                        <td className="p-2">
                          <input
                            aria-label={`City ${index + 1}`}
                            disabled={!canEdit}
                            {...register(`cityRates.${index}.city`)}
                            className="w-full min-h-9 px-2 border border-[#E2DFD7] text-xs font-medium"
                          />
                        </td>
                        <td className="p-2 min-w-[160px]">
                          <Select
                            aria-label={`Province ${index + 1}`}
                            disabled={!canEdit}
                            {...register(`cityRates.${index}.province`)}
                            options={PAKISTAN_PROVINCES.map((p) => ({ value: p, label: p }))}
                          />
                        </td>
                        <td className="p-2 w-32">
                          <input
                            type="number"
                            min={0}
                            aria-label={`Tariff PKR for ${field.city}`}
                            disabled={!canEdit}
                            value={paisaToPkr(watch(`cityRates.${index}.ratePaisa`) || 0)}
                            onChange={(e) =>
                              setValue(
                                `cityRates.${index}.ratePaisa`,
                                pkrToPaisa(Math.max(0, Number(e.target.value) || 0)),
                                { shouldDirty: true }
                              )
                            }
                            className="w-full min-h-9 px-2 border border-[#E2DFD7] font-mono text-xs"
                          />
                        </td>
                        <td className="p-2">
                          <input
                            aria-label={`ETA ${index + 1}`}
                            disabled={!canEdit}
                            {...register(`cityRates.${index}.etaDays`)}
                            className="w-full min-h-9 px-2 border border-[#E2DFD7] font-mono text-xs"
                          />
                        </td>
                        <td className="p-2">
                          <input
                            aria-label={`Courier ${index + 1}`}
                            disabled={!canEdit}
                            {...register(`cityRates.${index}.courierName`)}
                            className="w-full min-h-9 px-2 border border-[#E2DFD7] text-xs"
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="flex items-center justify-end gap-3">
              {isDirty && (
                <span className="text-xs font-mono text-[#A16207]">Unsaved changes pending</span>
              )}
              <button
                type="submit"
                disabled={!canEdit || saving}
                className="min-h-11 px-5 bg-[#0E0F12] text-white text-xs font-semibold hover:bg-[#23262E] disabled:opacity-40"
              >
                {saving ? 'Saving...' : 'Save Global Settings'}
              </button>
            </div>
          </form>
        )}
      </div>
    </AdminShell>
  );
}

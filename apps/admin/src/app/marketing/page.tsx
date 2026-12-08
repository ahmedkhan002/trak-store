'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Eye, Plus, Trash2 } from 'lucide-react';
import { formatPKR, paisaToPkr, pkrToPaisa } from '@trak/shared';
import { useAdminAuth } from '@/components/AdminAuthProvider';
import { AdminShell } from '@/components/AdminShell';
import type { AdminCms, AdminCollection, AdminDiscount } from '@/components/AdminTypes';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { Dialog } from '@/components/ui/Dialog';
import { Drawer } from '@/components/ui/Drawer';
import { FileDropzone } from '@/components/ui/FileDropzone';
import { FormField, inputBaseClass } from '@/components/ui/FormField';
import { Select } from '@/components/ui/Select';
import { StatusPill } from '@/components/ui/StatusPill';
import { Tabs } from '@/components/ui/Tabs';

export default function AdminMarketingPage() {
  const { apiFetch, token, can, isDemoAdmin, notify } = useAdminAuth();
  const canDiscount = can('discounts:write');
  const canCms = can('cms:write');

  const [activeTab, setActiveTab] = useState('discounts');
  const [discounts, setDiscounts] = useState<AdminDiscount[]>([]);
  const [cms, setCms] = useState<AdminCms | null>(null);
  const [collections, setCollections] = useState<AdminCollection[]>([]);
  const [loading, setLoading] = useState(true);
  const [savingCms, setSavingCms] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);

  // New discount form
  const [code, setCode] = useState('');
  const [description, setDescription] = useState('');
  const [type, setType] = useState<'PERCENTAGE' | 'FIXED' | 'FREE_SHIPPING'>('PERCENTAGE');
  const [valueInput, setValueInput] = useState(15);
  const [minOrderPkr, setMinOrderPkr] = useState(5000);
  const [usageLimit, setUsageLimit] = useState<string>('100');
  const [creatingDiscount, setCreatingDiscount] = useState(false);

  // Collection modal
  const [colDialogOpen, setColDialogOpen] = useState(false);
  const [editingCol, setEditingCol] = useState<AdminCollection | null>(null);
  const [colSlug, setColSlug] = useState('');
  const [colTitle, setColTitle] = useState('');
  const [colSubtitle, setColSubtitle] = useState('');
  const [colStory, setColStory] = useState('');
  const [colImage, setColImage] = useState('/images/editorial/collection-kinetic-asphalt.jpg');
  const [colIsDrop, setColIsDrop] = useState(false);
  const [colDropStart, setColDropStart] = useState('');
  const [colDropEnd, setColDropEnd] = useState('');
  const [colOrder, setColOrder] = useState(5);
  const [colBusy, setColBusy] = useState(false);
  const [deleteColTarget, setDeleteColTarget] = useState<AdminCollection | null>(null);

  const loadAll = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try {
      const [dRes, cRes, colRes] = await Promise.all([
        apiFetch<{ discounts: AdminDiscount[] }>('/admin/discounts'),
        apiFetch<{ cms: AdminCms }>('/admin/cms'),
        apiFetch<{ collections: AdminCollection[] }>('/admin/collections'),
      ]);
      setDiscounts(dRes.discounts || []);
      setCms({
        ...cRes.cms,
        announcementStatus: cRes.cms.announcementStatus || 'PUBLISHED',
        banners: cRes.cms.banners || [],
        homepageSections: cRes.cms.homepageSections || [],
        faqs: cRes.cms.faqs || [],
      });
      setCollections(colRes.collections || []);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to load marketing data', 'error');
    } finally {
      setLoading(false);
    }
  }, [token, apiFetch, notify]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const createDiscount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canDiscount) return;
    setCreatingDiscount(true);
    try {
      const val =
        type === 'FIXED' ? pkrToPaisa(valueInput) : type === 'PERCENTAGE' ? valueInput : 0;
      await apiFetch('/admin/discounts', {
        method: 'POST',
        body: JSON.stringify({
          code: code.trim().toUpperCase(),
          description: description.trim() || `Promo code ${code.trim().toUpperCase()}`,
          type,
          value: val,
          minOrderPaisa: pkrToPaisa(Math.max(0, minOrderPkr)),
          usageLimit: usageLimit.trim() ? Number(usageLimit) : null,
          expiresAt: new Date(Date.now() + 60 * 86400 * 1000).toISOString(),
          active: true,
        }),
      });
      notify(`Created discount code ${code.trim().toUpperCase()}`, 'success');
      setCode('');
      setDescription('');
      await loadAll();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to create discount', 'error');
    } finally {
      setCreatingDiscount(false);
    }
  };

  const toggleDiscount = async (d: AdminDiscount) => {
    if (!canDiscount) return;
    try {
      await apiFetch(`/admin/discounts/${d.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ active: !d.active }),
      });
      notify(`${d.code} is now ${!d.active ? 'active' : 'paused'}`, 'success');
      await loadAll();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to toggle discount', 'error');
    }
  };

  const saveCms = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cms || !canCms) return;
    setSavingCms(true);
    try {
      await apiFetch('/admin/cms', {
        method: 'PUT',
        body: JSON.stringify({
          announcementText: cms.announcementText,
          announcementLink: cms.announcementLink,
          announcementStatus: cms.announcementStatus || 'PUBLISHED',
          heroEyebrow: cms.heroEyebrow,
          heroHeadline: cms.heroHeadline,
          heroSubheadline: cms.heroSubheadline,
          heroCtaLabel: cms.heroCtaLabel,
          heroCtaHref: cms.heroCtaHref,
          banners: cms.banners || [],
          homepageSections: cms.homepageSections || [],
          faqs: cms.faqs || [],
        }),
      });
      notify('Saved CMS copy, banners, and revalidated storefront pages.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to save CMS', 'error');
    } finally {
      setSavingCms(false);
    }
  };

  const openCollectionEditor = (col?: AdminCollection) => {
    if (col) {
      setEditingCol(col);
      setColSlug(col.slug);
      setColTitle(col.title);
      setColSubtitle(col.subtitle);
      setColStory(col.story);
      setColImage(col.heroImage);
      setColIsDrop(col.isDrop);
      setColDropStart(col.dropStartsAt ? col.dropStartsAt.slice(0, 16) : '');
      setColDropEnd(col.dropEndsAt ? col.dropEndsAt.slice(0, 16) : '');
      setColOrder(col.sortOrder);
    } else {
      setEditingCol(null);
      setColSlug('');
      setColTitle('');
      setColSubtitle('');
      setColStory('');
      setColImage('/images/editorial/collection-kinetic-asphalt.jpg');
      setColIsDrop(false);
      setColDropStart('');
      setColDropEnd('');
      setColOrder(collections.length + 1);
    }
    setColDialogOpen(true);
  };

  const saveCollection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canCms) return;
    setColBusy(true);
    try {
      const payload = {
        slug: colSlug.trim().toLowerCase(),
        title: colTitle.trim(),
        subtitle: colSubtitle.trim(),
        story: colStory.trim(),
        heroImage: colImage.trim(),
        isDrop: colIsDrop,
        dropStartsAt: colDropStart ? new Date(colDropStart).toISOString() : null,
        dropEndsAt: colDropEnd ? new Date(colDropEnd).toISOString() : null,
        sortOrder: Number(colOrder) || 0,
      };
      if (editingCol) {
        await apiFetch(`/admin/collections/${editingCol.id}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
        notify(`Updated collection "${payload.title}"`, 'success');
      } else {
        await apiFetch('/admin/collections', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        notify(`Created collection "${payload.title}"`, 'success');
      }
      setColDialogOpen(false);
      await loadAll();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to save collection', 'error');
    } finally {
      setColBusy(false);
    }
  };

  const deleteCollection = async () => {
    if (!deleteColTarget || !canCms || isDemoAdmin) return;
    setColBusy(true);
    try {
      await apiFetch(`/admin/collections/${deleteColTarget.id}`, { method: 'DELETE' });
      notify(`Deleted collection ${deleteColTarget.title}`, 'success');
      setDeleteColTarget(null);
      await loadAll();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Delete failed', 'error');
    } finally {
      setColBusy(false);
    }
  };

  return (
    <AdminShell
      breadcrumbs={[{ label: 'Dashboard', href: '/' }, { label: 'Marketing & CMS' }]}
      requiredPermission="dashboard:read"
    >
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-display text-xl sm:text-2xl font-bold text-[#0E0F12]">
              Marketing, CMS & Capsule Drops
            </h1>
            <p className="text-xs text-[#575A63]">
              Manage discount rules, announcement bar, editorial hero, banners, homepage sections, and scheduled drops.
            </p>
          </div>
          {cms && (
            <button
              type="button"
              onClick={() => setPreviewOpen(true)}
              className="min-h-10 px-3.5 border border-[#E2DFD7] bg-white text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-[#ECEAE4]"
            >
              <Eye className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Preview Storefront CMS</span>
            </button>
          )}
        </div>

        <div className="bg-white border border-[#E2DFD7] px-4 pt-2">
          <Tabs
            tabs={[
              { id: 'discounts', label: 'Discount Codes', badge: discounts.length },
              { id: 'cms', label: 'Storefront CMS & Banners' },
              { id: 'collections', label: 'Collections & Drops', badge: collections.length },
            ]}
            activeTab={activeTab}
            onChange={setActiveTab}
          />
        </div>

        {loading ? (
          <div className="bg-white border border-[#E2DFD7] p-8 text-xs font-mono text-[#575A63]">
            Loading marketing console...
          </div>
        ) : (
          <>
            {/* TAB 1: DISCOUNTS */}
            {activeTab === 'discounts' && (
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
                <form
                  onSubmit={createDiscount}
                  className="bg-white border border-[#E2DFD7] p-4 sm:p-5 space-y-4 self-start"
                >
                  <h2 className="font-display text-sm font-bold text-[#0E0F12] border-b border-[#ECEAE4] pb-2">
                    Create Discount Code
                  </h2>
                  <FormField id="disc-code" label="Promo Code" required>
                    <input
                      id="disc-code"
                      required
                      disabled={!canDiscount}
                      value={code}
                      onChange={(e) => setCode(e.target.value.toUpperCase())}
                      placeholder="EID20"
                      className={`${inputBaseClass} font-mono uppercase`}
                    />
                  </FormField>
                  <FormField id="disc-desc" label="Description" required>
                    <input
                      id="disc-desc"
                      required
                      disabled={!canDiscount}
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      placeholder="20% off capsule launch pairs"
                      className={inputBaseClass}
                    />
                  </FormField>
                  <div className="grid grid-cols-2 gap-3">
                    <FormField id="disc-type" label="Type">
                      <Select
                        id="disc-type"
                        disabled={!canDiscount}
                        value={type}
                        onChange={(e) =>
                          setType(e.target.value as 'PERCENTAGE' | 'FIXED' | 'FREE_SHIPPING')
                        }
                        options={[
                          { value: 'PERCENTAGE', label: '% Off' },
                          { value: 'FIXED', label: 'Fixed PKR' },
                          { value: 'FREE_SHIPPING', label: 'Free Shipping' },
                        ]}
                      />
                    </FormField>
                    <FormField
                      id="disc-val"
                      label={type === 'PERCENTAGE' ? 'Percent %' : type === 'FIXED' ? 'Amount (PKR)' : 'Value'}
                    >
                      <input
                        id="disc-val"
                        type="number"
                        min={0}
                        disabled={!canDiscount || type === 'FREE_SHIPPING'}
                        value={type === 'FREE_SHIPPING' ? 0 : valueInput}
                        onChange={(e) => setValueInput(Number(e.target.value))}
                        className={`${inputBaseClass} font-mono`}
                      />
                    </FormField>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <FormField id="disc-min" label="Min Order (PKR)">
                      <input
                        id="disc-min"
                        type="number"
                        min={0}
                        disabled={!canDiscount}
                        value={minOrderPkr}
                        onChange={(e) => setMinOrderPkr(Number(e.target.value))}
                        className={`${inputBaseClass} font-mono`}
                      />
                    </FormField>
                    <FormField id="disc-limit" label="Usage Limit">
                      <input
                        id="disc-limit"
                        type="number"
                        min={1}
                        disabled={!canDiscount}
                        value={usageLimit}
                        onChange={(e) => setUsageLimit(e.target.value)}
                        className={`${inputBaseClass} font-mono`}
                      />
                    </FormField>
                  </div>
                  <button
                    type="submit"
                    disabled={!canDiscount || creatingDiscount || !code.trim()}
                    className="w-full min-h-10 bg-[#0E0F12] text-white text-xs font-semibold hover:bg-[#23262E] disabled:opacity-40"
                  >
                    {creatingDiscount ? 'Creating...' : 'Create Discount Code'}
                  </button>
                </form>

                <div className="lg:col-span-2 bg-white border border-[#E2DFD7] overflow-x-auto">
                  <table className="w-full text-xs text-left tabular-nums">
                    <thead className="bg-[#ECEAE4]/70 border-b border-[#E2DFD7] text-[#575A63]">
                      <tr>
                        <th className="py-3 px-4">Code</th>
                        <th className="py-3 px-4">Rule</th>
                        <th className="py-3 px-4">Min Order</th>
                        <th className="py-3 px-4">Usage</th>
                        <th className="py-3 px-4">Status</th>
                        <th className="py-3 px-4 text-right">Toggle</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#ECEAE4]">
                      {discounts.map((d) => (
                        <tr key={d.id}>
                          <td className="py-3 px-4">
                            <p className="font-mono font-bold text-[#0E0F12]">{d.code}</p>
                            <p className="text-[11px] text-[#575A63]">{d.description}</p>
                          </td>
                          <td className="py-3 px-4 font-mono">
                            {d.type === 'PERCENTAGE'
                              ? `${d.value}% OFF`
                              : d.type === 'FIXED'
                                ? `${formatPKR(d.value)} OFF`
                                : 'FREE SHIPPING'}
                          </td>
                          <td className="py-3 px-4 font-mono">
                            {d.minOrderPaisa > 0 ? `PKR ${paisaToPkr(d.minOrderPaisa)}` : 'None'}
                          </td>
                          <td className="py-3 px-4 font-mono">
                            {d.usedCount} / {d.usageLimit ?? '∞'}
                          </td>
                          <td className="py-3 px-4">
                            <StatusPill value={d.active ? 'ACTIVE' : 'INACTIVE'} />
                          </td>
                          <td className="py-3 px-4 text-right">
                            <button
                              type="button"
                              disabled={!canDiscount}
                              onClick={() => void toggleDiscount(d)}
                              className="min-h-8 px-2.5 border border-[#E2DFD7] bg-white text-[11px] font-semibold hover:bg-[#ECEAE4] disabled:opacity-40"
                            >
                              {d.active ? 'Disable' : 'Activate'}
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* TAB 2: STOREFRONT CMS */}
            {activeTab === 'cms' && cms && (
              <form onSubmit={saveCms} className="space-y-5">
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                  <div className="bg-white border border-[#E2DFD7] p-4 sm:p-5 space-y-4">
                    <h2 className="font-display text-sm font-bold text-[#0E0F12] border-b border-[#ECEAE4] pb-2">
                      Announcement Bar & Hero
                    </h2>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <FormField id="cms-ann-text" label="Announcement Copy" className="sm:col-span-2">
                        <input
                          id="cms-ann-text"
                          disabled={!canCms}
                          value={cms.announcementText}
                          onChange={(e) => setCms({ ...cms, announcementText: e.target.value })}
                          className={inputBaseClass}
                        />
                      </FormField>
                      <FormField id="cms-ann-status" label="Status">
                        <Select
                          id="cms-ann-status"
                          disabled={!canCms}
                          value={cms.announcementStatus || 'PUBLISHED'}
                          onChange={(e) =>
                            setCms({
                              ...cms,
                              announcementStatus: e.target.value as 'DRAFT' | 'PUBLISHED',
                            })
                          }
                          options={[
                            { value: 'PUBLISHED', label: 'PUBLISHED' },
                            { value: 'DRAFT', label: 'DRAFT' },
                          ]}
                        />
                      </FormField>
                    </div>
                    <FormField id="cms-ann-link" label="Announcement Link">
                      <input
                        id="cms-ann-link"
                        disabled={!canCms}
                        value={cms.announcementLink}
                        onChange={(e) => setCms({ ...cms, announcementLink: e.target.value })}
                        className={`${inputBaseClass} font-mono`}
                      />
                    </FormField>
                    <FormField id="cms-hero-eye" label="Hero Eyebrow">
                      <input
                        id="cms-hero-eye"
                        disabled={!canCms}
                        value={cms.heroEyebrow}
                        onChange={(e) => setCms({ ...cms, heroEyebrow: e.target.value })}
                        className={inputBaseClass}
                      />
                    </FormField>
                    <FormField id="cms-hero-head" label="Hero Headline">
                      <input
                        id="cms-hero-head"
                        disabled={!canCms}
                        value={cms.heroHeadline}
                        onChange={(e) => setCms({ ...cms, heroHeadline: e.target.value })}
                        className={inputBaseClass}
                      />
                    </FormField>
                    <FormField id="cms-hero-sub" label="Hero Subheadline">
                      <textarea
                        id="cms-hero-sub"
                        rows={3}
                        disabled={!canCms}
                        value={cms.heroSubheadline}
                        onChange={(e) => setCms({ ...cms, heroSubheadline: e.target.value })}
                        className={`${inputBaseClass} min-h-20`}
                      />
                    </FormField>
                  </div>

                  {/* Homepage Sections & Banners */}
                  <div className="space-y-5">
                    <div className="bg-white border border-[#E2DFD7] p-4 sm:p-5 space-y-3">
                      <h2 className="font-display text-sm font-bold text-[#0E0F12] border-b border-[#ECEAE4] pb-2">
                        Homepage Section Visibility & Draft State
                      </h2>
                      {(cms.homepageSections || []).map((sec, idx) => (
                        <div
                          key={sec.id}
                          className="p-2.5 border border-[#E2DFD7] bg-[#F7F6F2] flex flex-wrap items-center justify-between gap-2 text-xs"
                        >
                          <div className="flex items-center gap-2">
                            <input
                              type="checkbox"
                              disabled={!canCms}
                              checked={sec.visible}
                              aria-label={`Toggle section ${sec.title} visibility`}
                              onChange={(e) => {
                                const next = [...(cms.homepageSections || [])];
                                next[idx] = { ...sec, visible: e.target.checked };
                                setCms({ ...cms, homepageSections: next });
                              }}
                              className="accent-[#0E0F12] w-4 h-4"
                            />
                            <span className="font-semibold">{sec.title}</span>
                          </div>
                          <select
                            aria-label={`${sec.title} publish status`}
                            disabled={!canCms}
                            value={sec.status}
                            onChange={(e) => {
                              const next = [...(cms.homepageSections || [])];
                              next[idx] = {
                                ...sec,
                                status: e.target.value as 'DRAFT' | 'PUBLISHED',
                              };
                              setCms({ ...cms, homepageSections: next });
                            }}
                            className="min-h-8 px-2 bg-white border border-[#E2DFD7] font-mono text-[11px]"
                          >
                            <option value="PUBLISHED">PUBLISHED</option>
                            <option value="DRAFT">DRAFT</option>
                          </select>
                        </div>
                      ))}
                    </div>

                    <div className="bg-white border border-[#E2DFD7] p-4 sm:p-5 space-y-3">
                      <div className="flex items-center justify-between border-b border-[#ECEAE4] pb-2">
                        <h2 className="font-display text-sm font-bold text-[#0E0F12]">
                          Editorial Banners ({(cms.banners || []).length})
                        </h2>
                        <button
                          type="button"
                          disabled={!canCms}
                          onClick={() =>
                            setCms({
                              ...cms,
                              banners: [
                                ...(cms.banners || []),
                                {
                                  id: `bnr-${Date.now()}`,
                                  title: 'New Capsule Banner',
                                  subtitle: 'Limited run footwear exhibition',
                                  image: '/images/editorial/hero-exhibition.jpg',
                                  href: '/drops',
                                  placement: 'HOME_TOP',
                                  status: 'DRAFT',
                                },
                              ],
                            })
                          }
                          className="min-h-8 px-2.5 border border-[#E2DFD7] text-[11px] font-semibold inline-flex items-center gap-1 hover:bg-[#ECEAE4]"
                        >
                          <Plus className="w-3 h-3" /> Add Banner
                        </button>
                      </div>

                      {(cms.banners || []).map((b, idx) => (
                        <div key={b.id} className="border border-[#E2DFD7] p-3 space-y-2 text-xs">
                          <div className="flex items-center justify-between gap-2">
                            <input
                              type="text"
                              disabled={!canCms}
                              value={b.title}
                              onChange={(e) => {
                                const next = [...(cms.banners || [])];
                                next[idx] = { ...b, title: e.target.value };
                                setCms({ ...cms, banners: next });
                              }}
                              aria-label="Banner title"
                              className="font-semibold border-b border-transparent focus:border-[#0E0F12] focus:outline-none flex-1"
                            />
                            <select
                              aria-label="Banner status"
                              disabled={!canCms}
                              value={b.status}
                              onChange={(e) => {
                                const next = [...(cms.banners || [])];
                                next[idx] = {
                                  ...b,
                                  status: e.target.value as 'DRAFT' | 'PUBLISHED',
                                };
                                setCms({ ...cms, banners: next });
                              }}
                              className="min-h-8 px-2 border border-[#E2DFD7] font-mono text-[11px]"
                            >
                              <option value="PUBLISHED">PUBLISHED</option>
                              <option value="DRAFT">DRAFT</option>
                            </select>
                            <button
                              type="button"
                              disabled={!canCms}
                              onClick={() => {
                                const next = (cms.banners || []).filter((_, i) => i !== idx);
                                setCms({ ...cms, banners: next });
                              }}
                              aria-label="Delete banner"
                              className="min-w-8 min-h-8 border border-[#E2DFD7] text-[#B53816] inline-flex items-center justify-center"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                          <div className="grid grid-cols-2 gap-2">
                            <input
                              type="text"
                              disabled={!canCms}
                              value={b.href}
                              onChange={(e) => {
                                const next = [...(cms.banners || [])];
                                next[idx] = { ...b, href: e.target.value };
                                setCms({ ...cms, banners: next });
                              }}
                              placeholder="/drops"
                              className="min-h-8 px-2 border border-[#E2DFD7] font-mono text-[11px]"
                            />
                            <select
                              aria-label="Banner placement"
                              disabled={!canCms}
                              value={b.placement}
                              onChange={(e) => {
                                const next = [...(cms.banners || [])];
                                next[idx] = {
                                  ...b,
                                  placement: e.target.value as 'HOME_TOP' | 'SHOP_HEADER' | 'DROPS_HERO',
                                };
                                setCms({ ...cms, banners: next });
                              }}
                              className="min-h-8 px-2 border border-[#E2DFD7] font-mono text-[11px]"
                            >
                              <option value="HOME_TOP">HOME_TOP</option>
                              <option value="SHOP_HEADER">SHOP_HEADER</option>
                              <option value="DROPS_HERO">DROPS_HERO</option>
                            </select>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={!canCms || savingCms}
                    className="min-h-11 px-5 bg-[#0E0F12] text-white text-xs font-semibold hover:bg-[#23262E] disabled:opacity-40"
                  >
                    {savingCms ? 'Saving & Revalidating...' : 'Publish & Revalidate Storefront CMS'}
                  </button>
                </div>
              </form>
            )}

            {/* TAB 3: COLLECTIONS & DROPS */}
            {activeTab === 'collections' && (
              <div className="space-y-4">
                <div className="flex justify-end">
                  <button
                    type="button"
                    disabled={!canCms}
                    onClick={() => openCollectionEditor()}
                    className="min-h-10 px-4 bg-[#0E0F12] text-white text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-[#23262E] disabled:opacity-40"
                  >
                    <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>New Collection / Drop</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {collections.map((col) => (
                    <div key={col.id} className="bg-white border border-[#E2DFD7] p-4 space-y-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={col.heroImage}
                            alt={col.title}
                            className="w-16 h-16 object-cover border border-[#E2DFD7] shrink-0"
                          />
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <h3 className="font-display font-bold text-sm text-[#0E0F12] truncate">
                                {col.title}
                              </h3>
                              {col.isDrop && <StatusPill value="ACTIVE" label="LIMITED DROP" tone="accent" />}
                            </div>
                            <p className="font-mono text-[11px] text-[#575A63]">
                              /{col.slug} · {col.productCount || 0} products
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            disabled={!canCms}
                            onClick={() => openCollectionEditor(col)}
                            className="min-h-8 px-2.5 border border-[#E2DFD7] text-[11px] font-semibold hover:bg-[#ECEAE4] disabled:opacity-40"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            disabled={!canCms || isDemoAdmin}
                            title={
                              isDemoAdmin
                                ? 'Delete collection disabled for DEMO_ADMIN'
                                : 'Delete collection'
                            }
                            onClick={() => setDeleteColTarget(col)}
                            aria-label={`Delete ${col.title}`}
                            className="min-h-8 px-2 border border-[#FECACA] bg-[#FEF2F2] text-[#991B1B] disabled:opacity-40 disabled:cursor-not-allowed"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                      <p className="text-xs text-[#575A63] line-clamp-2">{col.subtitle}</p>
                      {col.isDrop && (col.dropStartsAt || col.dropEndsAt) && (
                        <p className="font-mono text-[11px] text-[#0E0F12] bg-[#F7F6F2] px-2.5 py-1 border border-[#E2DFD7]">
                          Drop window: {col.dropStartsAt ? new Date(col.dropStartsAt).toLocaleString() : 'Live'} →{' '}
                          {col.dropEndsAt ? new Date(col.dropEndsAt).toLocaleString() : 'Open'}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </>
        )}

        {/* Storefront CMS Preview Drawer */}
        <Drawer
          open={previewOpen}
          onClose={() => setPreviewOpen(false)}
          title="Storefront Exhibition CMS Preview"
          subtitle="Verify announcement bar, hero framing, and active banners before publishing"
          widthClass="max-w-xl"
        >
          {cms && (
            <div className="space-y-4">
              <div className="bg-[#0E0F12] text-white px-4 py-2 text-center text-[11px] font-mono">
                {cms.announcementStatus === 'DRAFT' ? '[DRAFT — HIDDEN] ' : ''}
                {cms.announcementText}
              </div>

              <div className="bg-[#0E0F12] text-white p-6 space-y-2 border border-[#0E0F12]">
                <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#C8F000]">
                  {cms.heroEyebrow}
                </p>
                <h3 className="font-display text-2xl font-bold">{cms.heroHeadline}</h3>
                <p className="text-xs text-[#ECEAE4]/85 leading-relaxed">{cms.heroSubheadline}</p>
                <span className="inline-block mt-2 px-4 py-2 bg-[#C8F000] text-[#0E0F12] text-xs font-bold">
                  {cms.heroCtaLabel}
                </span>
              </div>

              <div className="space-y-2">
                <p className="font-mono text-[10px] uppercase text-[#575A63]">
                  Configured Banners
                </p>
                {(cms.banners || []).map((b) => (
                  <div key={b.id} className="border border-[#E2DFD7] p-3 flex items-center justify-between gap-2 text-xs">
                    <div>
                      <p className="font-semibold">{b.title}</p>
                      <p className="font-mono text-[10px] text-[#575A63]">
                        {b.placement} → {b.href}
                      </p>
                    </div>
                    <StatusPill value={b.status} />
                  </div>
                ))}
              </div>
            </div>
          )}
        </Drawer>

        {/* Collection Create/Edit Dialog */}
        <Dialog
          open={colDialogOpen}
          onClose={() => setColDialogOpen(false)}
          title={editingCol ? `Edit Collection: ${editingCol.title}` : 'New Collection / Drop'}
          size="lg"
        >
          <form onSubmit={saveCollection} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <FormField id="col-title" label="Title" required>
                <input
                  id="col-title"
                  required
                  value={colTitle}
                  onChange={(e) => setColTitle(e.target.value)}
                  className={inputBaseClass}
                />
              </FormField>
              <FormField id="col-slug" label="Slug" required>
                <input
                  id="col-slug"
                  required
                  disabled={Boolean(editingCol)}
                  value={colSlug}
                  onChange={(e) => setColSlug(e.target.value.toLowerCase())}
                  placeholder="monolith-drops"
                  className={`${inputBaseClass} font-mono`}
                />
              </FormField>
            </div>

            <FormField id="col-sub" label="Subtitle" required>
              <input
                id="col-sub"
                required
                value={colSubtitle}
                onChange={(e) => setColSubtitle(e.target.value)}
                className={inputBaseClass}
              />
            </FormField>

            <FormField id="col-story" label="Editorial Story" required>
              <textarea
                id="col-story"
                rows={3}
                required
                value={colStory}
                onChange={(e) => setColStory(e.target.value)}
                className={`${inputBaseClass} min-h-20`}
              />
            </FormField>

            <div className="space-y-2">
              <FormField id="col-img" label="Hero Image URL" required>
                <input
                  id="col-img"
                  required
                  value={colImage}
                  onChange={(e) => setColImage(e.target.value)}
                  className={`${inputBaseClass} font-mono`}
                />
              </FormField>
              <FileDropzone
                label="Or upload collection cover photo"
                onUploadFile={async (file) => {
                  const fd = new FormData();
                  fd.append('file', file);
                  const res = await apiFetch<{ url: string }>('/admin/uploads', {
                    method: 'POST',
                    body: fd,
                  });
                  setColImage(res.url);
                }}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
              <label className="flex items-center gap-2 text-xs font-medium p-3 border border-[#E2DFD7] bg-[#F7F6F2]">
                <input
                  type="checkbox"
                  checked={colIsDrop}
                  onChange={(e) => setColIsDrop(e.target.checked)}
                  className="accent-[#0E0F12] w-4 h-4"
                />
                <span>Scheduled Limited Drop</span>
              </label>
              <FormField id="col-drop-start" label="Drop Starts At">
                <input
                  id="col-drop-start"
                  type="datetime-local"
                  value={colDropStart}
                  onChange={(e) => setColDropStart(e.target.value)}
                  className={`${inputBaseClass} font-mono`}
                />
              </FormField>
              <FormField id="col-drop-end" label="Drop Ends At">
                <input
                  id="col-drop-end"
                  type="datetime-local"
                  value={colDropEnd}
                  onChange={(e) => setColDropEnd(e.target.value)}
                  className={`${inputBaseClass} font-mono`}
                />
              </FormField>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-[#ECEAE4]">
              <button
                type="button"
                onClick={() => setColDialogOpen(false)}
                className="min-h-10 px-4 border border-[#E2DFD7] text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={colBusy}
                className="min-h-10 px-4 bg-[#0E0F12] text-white text-xs font-semibold"
              >
                {colBusy ? 'Saving...' : 'Save Collection'}
              </button>
            </div>
          </form>
        </Dialog>

        <ConfirmDialog
          open={Boolean(deleteColTarget)}
          onClose={() => setDeleteColTarget(null)}
          onConfirm={deleteCollection}
          title={`Delete collection "${deleteColTarget?.title || ''}"?`}
          description="Products assigned to this collection remain in the catalog, but this capsule page will be removed."
          confirmLabel="Delete Collection"
          tone="danger"
          busy={colBusy}
        />
      </div>
    </AdminShell>
  );
}

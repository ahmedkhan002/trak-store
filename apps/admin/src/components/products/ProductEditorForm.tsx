'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Controller, useFieldArray, useForm, type Resolver } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Copy,
  ExternalLink,
  Plus,
  Star,
  Trash2,
  XCircle,
} from 'lucide-react';
import {
  formatPKR,
  paisaToPkr,
  pkrToPaisa,
  productCreateSchema,
  STORE_CATEGORIES,
  type ProductCreateInput,
} from '@trak/shared';
import { useAdminAuth } from '@/components/AdminAuthProvider';
import type { AdminCollection, AdminProduct } from '@/components/AdminTypes';
import { Combobox } from '@/components/ui/Combobox';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { FileDropzone } from '@/components/ui/FileDropzone';
import { FormField, inputBaseClass } from '@/components/ui/FormField';
import { Select } from '@/components/ui/Select';
import { StatusPill } from '@/components/ui/StatusPill';
import { Tabs, type TabDefinition } from '@/components/ui/Tabs';

type ProductFormValues = ProductCreateInput;

const FORM_TABS: TabDefinition[] = [
  { id: 'general', label: '1. General' },
  { id: 'variants', label: '2. Variants' },
  { id: 'pricing', label: '3. Pricing & Sale' },
  { id: 'media', label: '4. Media' },
  { id: 'story', label: '5. Story' },
  { id: 'collections', label: '6. Collections & Tags' },
  { id: 'seo', label: '7. SEO' },
];

const QUICK_TAGS = [
  'trail',
  'court',
  'leather',
  'knit',
  'limited',
  'karachi',
  'minimal',
  'performance',
];

const EU_SIZE_PRESETS = [38, 39, 40, 41, 42, 43, 44, 45];

function slugify(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
}

function isoToDatetimeLocal(iso?: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function datetimeLocalToIso(localVal: string): string | null {
  if (!localVal.trim()) return null;
  const d = new Date(localVal);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

function buildDefaultValues(initial?: AdminProduct | null): ProductFormValues {
  if (!initial) {
    return {
      title: '',
      slug: '',
      subtitle: '',
      description: '',
      category: 'mens-shoes',
      collectionSlug: 'kinetic-asphalt',
      tags: ['trail'],
      pricePaisa: pkrToPaisa(19500),
      compareAtPricePaisa: null,
      saleStartsAt: null,
      saleEndsAt: null,
      images: ['/images/products/p88-0.jpg'],
      imageAlts: ['TRAK footwear studio side profile'],
      status: 'DRAFT',
      isNewArrival: true,
      isFeatured: false,
      dropEndsAt: null,
      story: {
        kicker: 'Studio Edition',
        origin: 'Engineered in Karachi for high-tempo asphalt transitions and all-day court comfort.',
        inspiration: 'Built around clean geometric seams and breathable upper architecture.',
        materials: ['Full-grain drum-dyed leather', 'Nitrogen EVA midsole', 'Gum-rubber cupsole'],
        construction: '360-degree sidewall stitch-down with an internal torsional shank.',
        designDetails: ['Perforated toe box', 'Waxed cotton laces', 'Removable ortho-foam insole'],
      },
      seo: {
        metaTitle: '',
        metaDescription: '',
        ogImage: '',
      },
      variants: [
        {
          sku: 'TRK-NEW-OBD-42',
          colorName: 'Obsidian',
          colorHex: '#0E0F12',
          sizeEu: 42,
          stock: 10,
          lowStockThreshold: 4,
          priceOverridePaisa: null,
        },
      ],
    };
  }

  return {
    title: initial.title,
    slug: initial.slug,
    subtitle: initial.subtitle,
    description: initial.description,
    category: initial.category,
    collectionSlug: initial.collectionSlug,
    tags: initial.tags || [],
    pricePaisa: initial.pricePaisa,
    compareAtPricePaisa: initial.compareAtPricePaisa ?? null,
    saleStartsAt: initial.saleStartsAt ?? null,
    saleEndsAt: initial.saleEndsAt ?? null,
    images: initial.images?.length ? initial.images : ['/images/products/p88-0.jpg'],
    imageAlts: initial.imageAlts || [],
    status: initial.status,
    isNewArrival: Boolean(initial.isNewArrival),
    isFeatured: Boolean(initial.isFeatured),
    dropEndsAt: initial.dropEndsAt ?? null,
    story: {
      kicker: initial.story?.kicker || 'Studio Edition',
      origin: initial.story?.origin || '',
      inspiration: initial.story?.inspiration || '',
      materials: initial.story?.materials?.length ? initial.story.materials : ['Engineered upper mesh'],
      construction: initial.story?.construction || '',
      designDetails: initial.story?.designDetails?.length
        ? initial.story.designDetails
        : ['Contoured cupsole'],
    },
    seo: {
      metaTitle: initial.seo?.metaTitle || '',
      metaDescription: initial.seo?.metaDescription || '',
      ogImage: initial.seo?.ogImage || '',
    },
    variants: initial.variants.map((v) => ({
      sku: v.sku,
      colorName: v.colorName,
      colorHex: v.colorHex,
      sizeEu: v.sizeEu,
      stock: v.stock,
      lowStockThreshold: v.lowStockThreshold,
      priceOverridePaisa: v.priceOverridePaisa ?? null,
    })),
  };
}

export function ProductEditorForm({
  mode,
  initialProduct,
}: {
  mode: 'create' | 'edit';
  initialProduct?: AdminProduct | null;
}) {
  const { apiFetch, notify, can, isDemoAdmin } = useAdminAuth();
  const router = useRouter();
  const canWrite = can('products:write');

  const [activeTab, setActiveTab] = useState('general');
  const [collections, setCollections] = useState<AdminCollection[]>([]);
  const [autoSlug, setAutoSlug] = useState(mode === 'create');
  const [slugStatus, setSlugStatus] = useState<'idle' | 'checking' | 'available' | 'taken'>('idle');
  const [customImageUrl, setCustomImageUrl] = useState('');
  const [tagsDraft, setTagsDraft] = useState(() =>
    (initialProduct?.tags || ['trail']).join(', ')
  );
  const [materialsDraft, setMaterialsDraft] = useState(() =>
    (
      initialProduct?.story?.materials || [
        'Full-grain drum-dyed leather',
        'Nitrogen EVA midsole',
        'Gum-rubber cupsole',
      ]
    ).join('\n')
  );
  const [detailsDraft, setDetailsDraft] = useState(() =>
    (
      initialProduct?.story?.designDetails || [
        'Perforated toe box',
        'Waxed cotton laces',
        'Removable ortho-foam insole',
      ]
    ).join('\n')
  );

  // Matrix Generator controls
  const [matrixColorName, setMatrixColorName] = useState('Obsidian Chalk');
  const [matrixColorHex, setMatrixColorHex] = useState('#0E0F12');
  const [matrixSkuPrefix, setMatrixSkuPrefix] = useState('TRK');
  const [matrixSizes, setMatrixSizes] = useState<number[]>([40, 41, 42, 43]);
  const [matrixStock, setMatrixStock] = useState(12);

  // Confirmations
  const [leaveConfirmOpen, setLeaveConfirmOpen] = useState(false);
  const [archiveConfirmOpen, setArchiveConfirmOpen] = useState(false);
  const [busyAction, setBusyAction] = useState<'save' | 'duplicate' | 'archive' | null>(null);

  const draftStorageKey = `trak_admin_product_draft:${mode}:${initialProduct?.id || 'new'}`;

  const {
    register,
    control,
    handleSubmit,
    watch,
    getValues,
    reset,
    setValue,
    formState: { errors, isDirty },
  } = useForm<ProductFormValues>({
    resolver: zodResolver(productCreateSchema) as unknown as Resolver<ProductFormValues>,
    defaultValues: buildDefaultValues(initialProduct),
    mode: 'onBlur',
  });

  const {
    fields: variantFields,
    append: appendVariant,
    remove: removeVariant,
  } = useFieldArray({
    control,
    name: 'variants',
  });

  const watchedTitle = watch('title');
  const watchedSlug = watch('slug');
  const watchedStatus = watch('status');
  const watchedPricePaisa = watch('pricePaisa');
  const watchedCompareAt = watch('compareAtPricePaisa');
  const watchedImages = watch('images');
  const watchedImageAlts = watch('imageAlts');
  const watchedStory = watch('story');
  const watchedSeo = watch('seo');
  const watchedTags = watch('tags');
  const watchedSaleStarts = watch('saleStartsAt');
  const watchedSaleEnds = watch('saleEndsAt');
  const watchedDropEnds = watch('dropEndsAt');

  useEffect(() => {
    apiFetch<{ collections: AdminCollection[] }>('/admin/collections')
      .then((res) => setCollections(res.collections || []))
      .catch(() => {
        // optional fallback handled by combobox
      });
  }, [apiFetch]);

  useEffect(() => {
    if (autoSlug && mode === 'create') {
      const next = slugify(watchedTitle || '');
      if (next !== watchedSlug) {
        setValue('slug', next, { shouldValidate: false });
      }
    }
  }, [watchedTitle, autoSlug, mode, watchedSlug, setValue]);

  useEffect(() => {
    const clean = watchedSlug.trim().toLowerCase();
    if (!clean || clean.length < 3 || !/^[a-z0-9-]+$/.test(clean)) {
      setSlugStatus('idle');
      return;
    }
    setSlugStatus('checking');
    const timer = setTimeout(() => {
      const exclude = initialProduct?.id ? `&excludeId=${encodeURIComponent(initialProduct.id)}` : '';
      apiFetch<{ available: boolean }>(
        `/admin/products/slug-available?slug=${encodeURIComponent(clean)}${exclude}`
      )
        .then((res) => setSlugStatus(res.available ? 'available' : 'taken'))
        .catch(() => setSlugStatus('idle'));
    }, 300);
    return () => clearTimeout(timer);
  }, [watchedSlug, initialProduct?.id, apiFetch]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const saved = window.sessionStorage.getItem(draftStorageKey);
      if (saved) {
        const parsed = productCreateSchema.partial().safeParse(JSON.parse(saved));
        if (parsed.success) {
          reset({ ...buildDefaultValues(initialProduct), ...parsed.data }, { keepDefaultValues: false });
          notify('Restored unsaved product draft from previous session.', 'info');
        }
      }
    } catch {
      // ignore invalid draft payload
    }
  }, [draftStorageKey, initialProduct, notify, reset]);

  useEffect(() => {
    if (!isDirty || typeof window === 'undefined') return;
    const saveDraft = () => {
      try {
        window.sessionStorage.setItem(draftStorageKey, JSON.stringify(getValues()));
      } catch {
        // ignore storage quota errors
      }
    };
    const timer = setTimeout(saveDraft, 400);
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      saveDraft();
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    window.addEventListener('trak:admin-session-expired', saveDraft);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('beforeunload', onBeforeUnload);
      window.removeEventListener('trak:admin-session-expired', saveDraft);
    };
  }, [isDirty, draftStorageKey, getValues, watchedTitle, watchedSlug, watchedPricePaisa]);

  const handleUploadFile = async (file: File) => {
    if (!canWrite) return;
    const fd = new FormData();
    fd.append('file', file);
    try {
      const res = await apiFetch<{ url: string }>('/admin/uploads', {
        method: 'POST',
        body: fd,
      });
      const curImgs = watch('images') || [];
      const curAlts = watch('imageAlts') || [];
      setValue('images', [...curImgs, res.url], { shouldDirty: true, shouldValidate: true });
      setValue('imageAlts', [...curAlts, `${watch('title') || 'TRAK Footwear'} studio view`], {
        shouldDirty: true,
      });
      notify(`Uploaded ${file.name}`, 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Image upload failed', 'error');
    }
  };

  const addImageUrl = () => {
    const url = customImageUrl.trim();
    if (!url) return;
    const curImgs = watch('images') || [];
    const curAlts = watch('imageAlts') || [];
    setValue('images', [...curImgs, url], { shouldDirty: true, shouldValidate: true });
    setValue('imageAlts', [...curAlts, `${watch('title') || 'TRAK Footwear'} product image`], {
      shouldDirty: true,
    });
    setCustomImageUrl('');
  };

  const moveImage = (idx: number, dir: -1 | 1) => {
    const imgs = [...(watch('images') || [])];
    const alts = [...(watch('imageAlts') || [])];
    const target = idx + dir;
    if (target < 0 || target >= imgs.length) return;
    [imgs[idx], imgs[target]] = [imgs[target]!, imgs[idx]!];
    [alts[idx], alts[target]] = [alts[target] || '', alts[idx] || ''];
    setValue('images', imgs, { shouldDirty: true });
    setValue('imageAlts', alts, { shouldDirty: true });
  };

  const makePrimaryImage = (idx: number) => {
    if (idx === 0) return;
    const imgs = [...(watch('images') || [])];
    const alts = [...(watch('imageAlts') || [])];
    const [picked] = imgs.splice(idx, 1);
    const [pickedAlt] = alts.splice(idx, 1);
    if (!picked) return;
    setValue('images', [picked, ...imgs], { shouldDirty: true });
    setValue('imageAlts', [pickedAlt || '', ...alts], { shouldDirty: true });
  };

  const removeImage = (idx: number) => {
    const imgs = [...(watch('images') || [])];
    const alts = [...(watch('imageAlts') || [])];
    if (imgs.length <= 1) {
      notify('At least one product image is required.', 'error');
      return;
    }
    imgs.splice(idx, 1);
    alts.splice(idx, 1);
    setValue('images', imgs, { shouldDirty: true });
    setValue('imageAlts', alts, { shouldDirty: true });
  };

  const generateVariantMatrix = () => {
    const existing = watch('variants') || [];
    const existingKeys = new Set(
      existing.map((v) => `${v.colorName.toLowerCase()}::${v.sizeEu}`)
    );
    const colorCode =
      matrixColorName
        .replace(/[^a-zA-Z0-9]/g, '')
        .slice(0, 3)
        .toUpperCase() || 'CLR';
    const prefix =
      matrixSkuPrefix
        .replace(/[^a-zA-Z0-9-]/g, '')
        .toUpperCase() || 'TRK';

    let added = 0;
    for (const sizeEu of matrixSizes) {
      const key = `${matrixColorName.trim().toLowerCase()}::${sizeEu}`;
      if (existingKeys.has(key)) continue;
      appendVariant({
        sku: `${prefix}-${colorCode}-${sizeEu}`,
        colorName: matrixColorName.trim() || 'Obsidian',
        colorHex: /^#[0-9A-Fa-f]{6}$/.test(matrixColorHex) ? matrixColorHex : '#0E0F12',
        sizeEu,
        stock: Math.max(0, Number(matrixStock) || 0),
        lowStockThreshold: 4,
        priceOverridePaisa: null,
      });
      added++;
    }
    if (added === 0) {
      notify('Selected color & size combinations are already present.', 'info');
    } else {
      notify(`Added ${added} variant rows to the matrix.`, 'success');
    }
  };

  const onSubmit = async (values: ProductFormValues) => {
    if (!canWrite) return;
    if (slugStatus === 'taken') {
      notify('Product slug is already taken. Choose a unique slug.', 'error');
      setActiveTab('general');
      return;
    }
    setBusyAction('save');
    try {
      if (mode === 'create') {
        const res = await apiFetch<{ product: AdminProduct }>('/admin/products', {
          method: 'POST',
          body: JSON.stringify(values),
        });
        if (typeof window !== 'undefined') window.sessionStorage.removeItem(draftStorageKey);
        notify(`Created "${res.product.title}"`, 'success');
        router.push(`/products/${res.product.id}`);
      } else if (initialProduct) {
        await apiFetch<{ product: AdminProduct }>(`/admin/products/${initialProduct.id}`, {
          method: 'PATCH',
          body: JSON.stringify(values),
        });
        if (typeof window !== 'undefined') window.sessionStorage.removeItem(draftStorageKey);
        notify(`Updated "${values.title}" and revalidated storefront cache.`, 'success');
        router.refresh();
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to save product', 'error');
    } finally {
      setBusyAction(null);
    }
  };

  const handleDuplicate = async () => {
    if (!initialProduct || !canWrite) return;
    setBusyAction('duplicate');
    try {
      const res = await apiFetch<{ product: AdminProduct }>(
        `/admin/products/${initialProduct.id}/duplicate`,
        { method: 'POST' }
      );
      notify(`Duplicated as draft "${res.product.title}"`, 'success');
      router.push(`/products/${res.product.id}`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Duplicate failed', 'error');
    } finally {
      setBusyAction(null);
    }
  };

  const handleArchive = async () => {
    if (!initialProduct || !canWrite || isDemoAdmin) return;
    setBusyAction('archive');
    try {
      await apiFetch(`/admin/products/${initialProduct.id}`, { method: 'DELETE' });
      notify(`Archived "${initialProduct.title}"`, 'success');
      setArchiveConfirmOpen(false);
      router.push('/products');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Archive failed', 'error');
    } finally {
      setBusyAction(null);
    }
  };

  const collectionOptions =
    collections.length > 0
      ? collections.map((c) => ({ value: c.slug, label: c.title, meta: c.slug }))
      : [
          { value: 'kinetic-asphalt', label: 'Kinetic Asphalt', meta: 'kinetic-asphalt' },
          { value: 'monolith-drops', label: 'Monolith Drops', meta: 'monolith-drops' },
          { value: 'coastal-drift', label: 'Coastal Drift', meta: 'coastal-drift' },
          { value: 'heritage-stride', label: 'Heritage Stride', meta: 'heritage-stride' },
        ];

  const errorKeys = Object.keys(errors);
  const effectiveSeoTitle = watchedSeo?.metaTitle || `${watchedTitle || 'TRAK Silhouette'} — TRAK Footwear`;
  const effectiveSeoDesc =
    watchedSeo?.metaDescription ||
    watch('subtitle') ||
    'Engineered architectural footwear crafted for modern asphalt pacing.';

  return (
    <form
      onSubmit={handleSubmit(onSubmit, () => {
        notify('Review highlighted validation fields before saving.', 'error');
      })}
      className="space-y-5"
      noValidate
    >
      {/* Top Action Header */}
      <div className="bg-white border border-[#E2DFD7] p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="font-display text-xl font-bold text-[#0E0F12] truncate">
              {mode === 'create' ? 'New Footwear Exhibition' : initialProduct?.title || 'Edit Product'}
            </h1>
            <StatusPill value={watchedStatus} />
            {isDirty && (
              <span className="text-[11px] font-mono px-2 py-0.5 bg-[#FEFCE8] text-[#713F12] border border-[#FDE047]">
                UNSAVED CHANGES
              </span>
            )}
          </div>
          <p className="text-xs text-[#575A63] font-mono">
            {watchedSlug ? `/products/${watchedSlug}` : 'Slug pending'} · {formatPKR(watchedPricePaisa)}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => (isDirty ? setLeaveConfirmOpen(true) : router.push('/products'))}
            className="min-h-10 px-3.5 border border-[#E2DFD7] bg-white text-xs font-semibold text-[#0E0F12] hover:bg-[#F7F6F2]"
          >
            Back to Catalog
          </button>

          {mode === 'edit' && initialProduct && (
            <>
              <a
                href={`/products/${initialProduct.slug}`}
                target="_blank"
                rel="noreferrer"
                className="min-h-10 px-3 border border-[#E2DFD7] bg-white text-xs font-semibold text-[#0E0F12] inline-flex items-center gap-1.5 hover:bg-[#F7F6F2]"
              >
                <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                <span>View Live</span>
              </a>

              <button
                type="button"
                disabled={!canWrite || busyAction !== null}
                onClick={() => void handleDuplicate()}
                className="min-h-10 px-3 border border-[#E2DFD7] bg-white text-xs font-semibold text-[#0E0F12] inline-flex items-center gap-1.5 hover:bg-[#F7F6F2] disabled:opacity-40"
              >
                <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Duplicate</span>
              </button>

              <button
                type="button"
                disabled={!canWrite || isDemoAdmin || busyAction !== null}
                title={
                  isDemoAdmin
                    ? 'Destructive archive disabled for Demo Admin role'
                    : 'Archive product from catalog'
                }
                onClick={() => setArchiveConfirmOpen(true)}
                className="min-h-10 px-3 border border-[#FECACA] bg-[#FEF2F2] text-xs font-semibold text-[#991B1B] inline-flex items-center gap-1.5 hover:bg-[#FEE2E2] disabled:opacity-45 disabled:cursor-not-allowed"
              >
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{isDemoAdmin ? 'Archive (Disabled for Demo Admin)' : 'Archive'}</span>
              </button>
            </>
          )}

          <button
            type="submit"
            disabled={!canWrite || busyAction !== null}
            className="min-h-10 px-4 bg-[#0E0F12] text-white text-xs font-semibold hover:bg-[#23262E] disabled:opacity-40"
          >
            {busyAction === 'save'
              ? 'Saving...'
              : mode === 'create'
                ? 'Create Product'
                : 'Save & Revalidate'}
          </button>
        </div>
      </div>

      {errorKeys.length > 0 && (
        <div
          role="alert"
          className="bg-[#FEF2F2] border border-[#FECACA] px-4 py-3 text-xs text-[#991B1B]"
        >
          Validation issues detected in: <span className="font-mono">{errorKeys.join(', ')}</span>.
          Inspect each tab below before saving.
        </div>
      )}

      <div className="bg-white border border-[#E2DFD7]">
        <div className="px-4 pt-2 bg-[#F7F6F2]/60">
          <Tabs tabs={FORM_TABS} activeTab={activeTab} onChange={setActiveTab} />
        </div>

        <div className="p-4 sm:p-6">
          {/* TAB 1: GENERAL */}
          {activeTab === 'general' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              <FormField
                id="prod-title"
                label="Product Title"
                required
                error={errors.title?.message}
              >
                <input
                  id="prod-title"
                  {...register('title')}
                  disabled={!canWrite}
                  placeholder="e.g. TRAK Apex 01 — Crimson Basalt"
                  className={inputBaseClass}
                />
              </FormField>

              <FormField
                id="prod-slug"
                label="URL Slug"
                required
                error={
                  slugStatus === 'taken'
                    ? 'Slug is already in use by another product'
                    : errors.slug?.message
                }
                hint="Lowercase alphanumeric and hyphens only"
              >
                <div className="space-y-1.5">
                  <div className="flex gap-2">
                    <input
                      id="prod-slug"
                      {...register('slug')}
                      disabled={!canWrite}
                      onChange={(e) => {
                        setAutoSlug(false);
                        setValue('slug', slugify(e.target.value), {
                          shouldDirty: true,
                          shouldValidate: true,
                        });
                      }}
                      placeholder="trak-apex-01-crimson"
                      className={`${inputBaseClass} font-mono`}
                    />
                    {mode === 'create' && (
                      <button
                        type="button"
                        onClick={() => {
                          setAutoSlug(true);
                          setValue('slug', slugify(watchedTitle || ''), { shouldDirty: true });
                        }}
                        className="min-h-10 px-3 border border-[#E2DFD7] text-xs font-medium bg-[#F7F6F2] hover:bg-[#ECEAE4] shrink-0"
                      >
                        Auto
                      </button>
                    )}
                  </div>
                  {slugStatus === 'available' && (
                    <p className="text-[11px] text-[#15803D] inline-flex items-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                      Slug is unique and available
                    </p>
                  )}
                  {slugStatus === 'taken' && (
                    <p className="text-[11px] text-[#B53816] inline-flex items-center gap-1">
                      <XCircle className="w-3.5 h-3.5" aria-hidden="true" />
                      Slug already exists in catalog
                    </p>
                  )}
                </div>
              </FormField>

              <FormField
                id="prod-subtitle"
                label="Exhibition Subtitle"
                required
                error={errors.subtitle?.message}
                className="lg:col-span-2"
              >
                <input
                  id="prod-subtitle"
                  {...register('subtitle')}
                  disabled={!canWrite}
                  placeholder="High-cut asphalt court silhouette engineered for urban cadence"
                  className={inputBaseClass}
                />
              </FormField>

              <FormField
                id="prod-description"
                label="Product Description"
                required
                error={errors.description?.message}
                className="lg:col-span-2"
              >
                <textarea
                  id="prod-description"
                  rows={4}
                  {...register('description')}
                  disabled={!canWrite}
                  className={`${inputBaseClass} min-h-24`}
                />
              </FormField>

              <FormField id="prod-category" label="Category" required error={errors.category?.message}>
                <Select
                  id="prod-category"
                  disabled={!canWrite}
                  {...register('category')}
                  options={STORE_CATEGORIES.map((c) => ({ value: c, label: c }))}
                />
              </FormField>

              <FormField id="prod-status" label="Publication Status" required error={errors.status?.message}>
                <Select
                  id="prod-status"
                  disabled={!canWrite}
                  {...register('status')}
                  options={[
                    { value: 'DRAFT', label: 'DRAFT — Hidden from storefront' },
                    { value: 'PUBLISHED', label: 'PUBLISHED — Live on storefront' },
                    { value: 'ARCHIVED', label: 'ARCHIVED — Retired silhouette' },
                  ]}
                />
              </FormField>

              <div className="lg:col-span-2 grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2 border-t border-[#ECEAE4]">
                <label className="flex items-center gap-2.5 text-xs font-medium cursor-pointer p-3 border border-[#E2DFD7] bg-[#F7F6F2]">
                  <input
                    type="checkbox"
                    disabled={!canWrite}
                    {...register('isNewArrival')}
                    className="accent-[#0E0F12] w-4 h-4"
                  />
                  <span>Mark as New Arrival</span>
                </label>

                <label className="flex items-center gap-2.5 text-xs font-medium cursor-pointer p-3 border border-[#E2DFD7] bg-[#F7F6F2]">
                  <input
                    type="checkbox"
                    disabled={!canWrite}
                    {...register('isFeatured')}
                    className="accent-[#0E0F12] w-4 h-4"
                  />
                  <span>Feature on Homepage</span>
                </label>

                <FormField id="prod-drop-ends" label="Drop Ends At (Optional)">
                  <input
                    id="prod-drop-ends"
                    type="datetime-local"
                    disabled={!canWrite}
                    value={isoToDatetimeLocal(watchedDropEnds)}
                    onChange={(e) =>
                      setValue('dropEndsAt', datetimeLocalToIso(e.target.value), {
                        shouldDirty: true,
                      })
                    }
                    className={`${inputBaseClass} font-mono`}
                  />
                </FormField>
              </div>
            </div>
          )}

          {/* TAB 2: VARIANTS */}
          {activeTab === 'variants' && (
            <div className="space-y-6">
              <div className="bg-[#F7F6F2] border border-[#E2DFD7] p-4 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="font-display text-sm font-bold text-[#0E0F12]">
                      Color × EU Size Matrix Generator
                    </h2>
                    <p className="text-xs text-[#575A63]">
                      Pick a colorway and EU sizes to append structured SKU rows immediately.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={!canWrite}
                    onClick={generateVariantMatrix}
                    className="min-h-10 px-4 bg-[#0E0F12] text-white text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-[#23262E] disabled:opacity-40"
                  >
                    <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Generate Matrix Rows</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                  <FormField id="mx-sku" label="SKU Prefix">
                    <input
                      id="mx-sku"
                      value={matrixSkuPrefix}
                      onChange={(e) => setMatrixSkuPrefix(e.target.value)}
                      className={`${inputBaseClass} font-mono uppercase`}
                    />
                  </FormField>
                  <FormField id="mx-color" label="Color Name">
                    <input
                      id="mx-color"
                      value={matrixColorName}
                      onChange={(e) => setMatrixColorName(e.target.value)}
                      className={inputBaseClass}
                    />
                  </FormField>
                  <FormField id="mx-hex" label="Color Hex">
                    <div className="flex gap-2">
                      <input
                        type="color"
                        aria-label="Color swatch picker"
                        value={/^#[0-9A-Fa-f]{6}$/.test(matrixColorHex) ? matrixColorHex : '#0E0F12'}
                        onChange={(e) => setMatrixColorHex(e.target.value)}
                        className="w-11 h-10 p-1 bg-white border border-[#E2DFD7]"
                      />
                      <input
                        id="mx-hex"
                        value={matrixColorHex}
                        onChange={(e) => setMatrixColorHex(e.target.value)}
                        className={`${inputBaseClass} font-mono`}
                      />
                    </div>
                  </FormField>
                  <FormField id="mx-stock" label="Initial Stock / Size">
                    <input
                      id="mx-stock"
                      type="number"
                      min={0}
                      value={matrixStock}
                      onChange={(e) => setMatrixStock(Number(e.target.value))}
                      className={`${inputBaseClass} font-mono`}
                    />
                  </FormField>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[11px] font-mono uppercase text-[#575A63] mr-1">
                    EU Sizes:
                  </span>
                  {EU_SIZE_PRESETS.map((sz) => {
                    const checked = matrixSizes.includes(sz);
                    return (
                      <button
                        key={sz}
                        type="button"
                        onClick={() =>
                          setMatrixSizes((prev) =>
                            checked ? prev.filter((x) => x !== sz) : [...prev, sz].sort((a, b) => a - b)
                          )
                        }
                        className={`min-h-9 px-3 text-xs font-mono border ${
                          checked
                            ? 'bg-[#0E0F12] text-white border-[#0E0F12]'
                            : 'bg-white text-[#0E0F12] border-[#E2DFD7]'
                        }`}
                      >
                        EU {sz}
                      </button>
                    );
                  })}
                </div>
              </div>

              {errors.variants?.message && (
                <p role="alert" className="text-xs font-medium text-[#B53816]">
                  {errors.variants.message}
                </p>
              )}

              <div className="overflow-x-auto border border-[#E2DFD7]">
                <table className="w-full text-xs text-left tabular-nums">
                  <thead className="bg-[#ECEAE4]/70 border-b border-[#E2DFD7] text-[#575A63]">
                    <tr>
                      <th className="py-2.5 px-3">SKU</th>
                      <th className="py-2.5 px-3">Color</th>
                      <th className="py-2.5 px-3">Hex</th>
                      <th className="py-2.5 px-3">EU Size</th>
                      <th className="py-2.5 px-3">Stock</th>
                      <th className="py-2.5 px-3">Low Threshold</th>
                      <th className="py-2.5 px-3">Price Override (PKR)</th>
                      <th className="py-2.5 px-3 text-right">Remove</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#ECEAE4]">
                    {variantFields.map((field, index) => (
                      <tr key={field.id}>
                        <td className="p-2 min-w-[150px]">
                          <input
                            aria-label={`Variant ${index + 1} SKU`}
                            disabled={!canWrite}
                            {...register(`variants.${index}.sku`)}
                            className="w-full min-h-9 px-2 border border-[#E2DFD7] font-mono text-xs"
                          />
                        </td>
                        <td className="p-2 min-w-[130px]">
                          <input
                            aria-label={`Variant ${index + 1} Color`}
                            disabled={!canWrite}
                            {...register(`variants.${index}.colorName`)}
                            className="w-full min-h-9 px-2 border border-[#E2DFD7] text-xs"
                          />
                        </td>
                        <td className="p-2 min-w-[100px]">
                          <input
                            aria-label={`Variant ${index + 1} Color Hex`}
                            disabled={!canWrite}
                            {...register(`variants.${index}.colorHex`)}
                            className="w-full min-h-9 px-2 border border-[#E2DFD7] font-mono text-xs"
                          />
                        </td>
                        <td className="p-2 w-24">
                          <input
                            type="number"
                            aria-label={`Variant ${index + 1} Size EU`}
                            disabled={!canWrite}
                            {...register(`variants.${index}.sizeEu`, { valueAsNumber: true })}
                            className="w-full min-h-9 px-2 border border-[#E2DFD7] font-mono text-xs"
                          />
                        </td>
                        <td className="p-2 w-24">
                          <input
                            type="number"
                            aria-label={`Variant ${index + 1} Stock`}
                            disabled={!canWrite}
                            {...register(`variants.${index}.stock`, { valueAsNumber: true })}
                            className="w-full min-h-9 px-2 border border-[#E2DFD7] font-mono text-xs"
                          />
                        </td>
                        <td className="p-2 w-24">
                          <input
                            type="number"
                            aria-label={`Variant ${index + 1} Low Stock Threshold`}
                            disabled={!canWrite}
                            {...register(`variants.${index}.lowStockThreshold`, { valueAsNumber: true })}
                            className="w-full min-h-9 px-2 border border-[#E2DFD7] font-mono text-xs"
                          />
                        </td>
                        <td className="p-2 w-36">
                          <Controller
                            control={control}
                            name={`variants.${index}.priceOverridePaisa`}
                            render={({ field: pf }) => (
                              <input
                                type="number"
                                min={0}
                                placeholder="Default"
                                aria-label={`Variant ${index + 1} Price Override PKR`}
                                disabled={!canWrite}
                                value={pf.value ? paisaToPkr(pf.value) : ''}
                                onChange={(e) => {
                                  const raw = e.target.value.trim();
                                  pf.onChange(raw ? pkrToPaisa(Number(raw)) : null);
                                }}
                                className="w-full min-h-9 px-2 border border-[#E2DFD7] font-mono text-xs"
                              />
                            )}
                          />
                        </td>
                        <td className="p-2 text-right">
                          <button
                            type="button"
                            disabled={!canWrite || variantFields.length <= 1}
                            onClick={() => removeVariant(index)}
                            aria-label={`Delete variant ${index + 1}`}
                            className="min-w-9 min-h-9 inline-flex items-center justify-center border border-[#E2DFD7] text-[#B53816] hover:bg-[#FEF2F2] disabled:opacity-35"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 3: PRICING & SALE */}
          {activeTab === 'pricing' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              <FormField
                id="prod-price-pkr"
                label="Selling Price (PKR)"
                required
                error={errors.pricePaisa?.message}
                hint={`Stored internally as ${watchedPricePaisa} integer paisa (no floats)`}
              >
                <input
                  id="prod-price-pkr"
                  type="number"
                  min={1}
                  disabled={!canWrite}
                  value={paisaToPkr(watchedPricePaisa || 0)}
                  onChange={(e) =>
                    setValue('pricePaisa', pkrToPaisa(Math.max(1, Number(e.target.value) || 0)), {
                      shouldDirty: true,
                      shouldValidate: true,
                    })
                  }
                  className={`${inputBaseClass} font-mono tabular-nums`}
                />
              </FormField>

              <FormField
                id="prod-compare-pkr"
                label="Compare-At Price (PKR, Optional)"
                error={errors.compareAtPricePaisa?.message}
                hint="Displays strikethrough retail anchor when higher than selling price"
              >
                <input
                  id="prod-compare-pkr"
                  type="number"
                  min={0}
                  disabled={!canWrite}
                  value={watchedCompareAt ? paisaToPkr(watchedCompareAt) : ''}
                  placeholder="Optional"
                  onChange={(e) => {
                    const raw = e.target.value.trim();
                    setValue(
                      'compareAtPricePaisa',
                      raw ? pkrToPaisa(Math.max(1, Number(raw) || 0)) : null,
                      { shouldDirty: true, shouldValidate: true }
                    );
                  }}
                  className={`${inputBaseClass} font-mono tabular-nums`}
                />
              </FormField>

              <FormField id="prod-sale-start" label="Scheduled Sale Start (Optional)">
                <input
                  id="prod-sale-start"
                  type="datetime-local"
                  disabled={!canWrite}
                  value={isoToDatetimeLocal(watchedSaleStarts)}
                  onChange={(e) =>
                    setValue('saleStartsAt', datetimeLocalToIso(e.target.value), {
                      shouldDirty: true,
                    })
                  }
                  className={`${inputBaseClass} font-mono`}
                />
              </FormField>

              <FormField id="prod-sale-end" label="Scheduled Sale End (Optional)">
                <input
                  id="prod-sale-end"
                  type="datetime-local"
                  disabled={!canWrite}
                  value={isoToDatetimeLocal(watchedSaleEnds)}
                  onChange={(e) =>
                    setValue('saleEndsAt', datetimeLocalToIso(e.target.value), {
                      shouldDirty: true,
                    })
                  }
                  className={`${inputBaseClass} font-mono`}
                />
              </FormField>

              <div className="sm:col-span-2 bg-[#F7F6F2] border border-[#E2DFD7] p-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-[11px] font-mono uppercase text-[#575A63]">
                    Storefront Pricing Badge Preview
                  </p>
                  <div className="mt-1 flex items-baseline gap-3 font-mono tabular-nums">
                    <span className="text-lg font-bold text-[#0E0F12]">
                      {formatPKR(watchedPricePaisa)}
                    </span>
                    {watchedCompareAt && watchedCompareAt > watchedPricePaisa && (
                      <>
                        <span className="text-sm line-through text-[#575A63]">
                          {formatPKR(watchedCompareAt)}
                        </span>
                        <span className="px-2 py-0.5 text-[11px] font-semibold bg-[#C8F000] text-[#0E0F12]">
                          SAVE{' '}
                          {Math.round(
                            ((watchedCompareAt - watchedPricePaisa) / watchedCompareAt) * 100
                          )}
                          %
                        </span>
                      </>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 4: MEDIA */}
          {activeTab === 'media' && (
            <div className="space-y-5">
              <FileDropzone
                onUploadFile={handleUploadFile}
                disabled={!canWrite}
                label="Drop product PNG / JPG / WebP or browse files"
                maxHint={
                  isDemoAdmin
                    ? 'PNG, JPG, or WebP · Demo Admin limit: max 1 MB per file'
                    : 'PNG, JPG, or WebP · Max 5 MB per file'
                }
              />

              <div className="flex flex-wrap gap-2">
                <input
                  type="text"
                  value={customImageUrl}
                  onChange={(e) => setCustomImageUrl(e.target.value)}
                  disabled={!canWrite}
                  placeholder="Or paste an image path/URL e.g. /images/products/p88-1.jpg"
                  aria-label="Image URL to add"
                  className={`${inputBaseClass} flex-1 min-w-[240px] font-mono`}
                />
                <button
                  type="button"
                  disabled={!canWrite || !customImageUrl.trim()}
                  onClick={addImageUrl}
                  className="min-h-10 px-4 border border-[#E2DFD7] bg-white text-xs font-semibold hover:bg-[#ECEAE4] disabled:opacity-40"
                >
                  Add URL
                </button>
              </div>

              {errors.images?.message && (
                <p role="alert" className="text-xs font-medium text-[#B53816]">
                  {errors.images.message}
                </p>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {(watchedImages || []).map((imgUrl, idx) => (
                  <div
                    key={`${imgUrl}-${idx}`}
                    className="border border-[#E2DFD7] bg-[#F7F6F2] p-3 flex gap-3 items-start"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={imgUrl}
                      alt={(watchedImageAlts || [])[idx] || `Product media ${idx + 1}`}
                      className="w-24 h-24 object-cover bg-white border border-[#E2DFD7] shrink-0"
                    />
                    <div className="flex-1 min-w-0 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-mono uppercase font-semibold text-[#0E0F12]">
                          {idx === 0 ? 'PRIMARY EXHIBITION SHOT' : `GALLERY #${idx + 1}`}
                        </span>
                        <div className="flex items-center gap-1">
                          {idx !== 0 && (
                            <button
                              type="button"
                              disabled={!canWrite}
                              onClick={() => makePrimaryImage(idx)}
                              title="Set as primary image"
                              className="min-h-8 px-2 bg-white border border-[#E2DFD7] text-[11px] font-medium inline-flex items-center gap-1 hover:bg-[#ECEAE4]"
                            >
                              <Star className="w-3 h-3" aria-hidden="true" />
                              Primary
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={!canWrite || idx === 0}
                            onClick={() => moveImage(idx, -1)}
                            aria-label="Move image up"
                            className="min-w-8 min-h-8 bg-white border border-[#E2DFD7] inline-flex items-center justify-center disabled:opacity-35"
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={!canWrite || idx === watchedImages.length - 1}
                            onClick={() => moveImage(idx, 1)}
                            aria-label="Move image down"
                            className="min-w-8 min-h-8 bg-white border border-[#E2DFD7] inline-flex items-center justify-center disabled:opacity-35"
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={!canWrite || watchedImages.length <= 1}
                            onClick={() => removeImage(idx)}
                            aria-label="Remove image"
                            className="min-w-8 min-h-8 bg-white border border-[#E2DFD7] text-[#B53816] inline-flex items-center justify-center disabled:opacity-35"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                      <p className="text-[11px] font-mono text-[#575A63] truncate">{imgUrl}</p>
                      <input
                        type="text"
                        disabled={!canWrite}
                        placeholder="Descriptive alt text for accessibility..."
                        aria-label={`Alt text for image ${idx + 1}`}
                        value={(watchedImageAlts || [])[idx] || ''}
                        onChange={(e) => {
                          const next = [...(watch('imageAlts') || [])];
                          next[idx] = e.target.value;
                          setValue('imageAlts', next, { shouldDirty: true });
                        }}
                        className="w-full min-h-9 px-2.5 text-xs bg-white border border-[#E2DFD7] focus:outline-none focus:border-[#0E0F12]"
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* TAB 5: STORY */}
          {activeTab === 'story' && (
            <div className="grid grid-cols-1 xl:grid-cols-5 gap-6">
              <div className="xl:col-span-3 space-y-4">
                <FormField
                  id="story-kicker"
                  label="Story Kicker"
                  required
                  error={errors.story?.kicker?.message}
                >
                  <input
                    id="story-kicker"
                    disabled={!canWrite}
                    {...register('story.kicker')}
                    className={inputBaseClass}
                  />
                </FormField>

                <FormField
                  id="story-origin"
                  label="Origin Narrative"
                  required
                  error={errors.story?.origin?.message}
                >
                  <textarea
                    id="story-origin"
                    rows={3}
                    disabled={!canWrite}
                    {...register('story.origin')}
                    className={`${inputBaseClass} min-h-20`}
                  />
                </FormField>

                <FormField
                  id="story-inspiration"
                  label="Design Inspiration"
                  required
                  error={errors.story?.inspiration?.message}
                >
                  <textarea
                    id="story-inspiration"
                    rows={3}
                    disabled={!canWrite}
                    {...register('story.inspiration')}
                    className={`${inputBaseClass} min-h-20`}
                  />
                </FormField>

                <FormField
                  id="story-construction"
                  label="Construction & Craftsmanship"
                  required
                  error={errors.story?.construction?.message}
                >
                  <textarea
                    id="story-construction"
                    rows={3}
                    disabled={!canWrite}
                    {...register('story.construction')}
                    className={`${inputBaseClass} min-h-20`}
                  />
                </FormField>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <FormField
                    id="story-materials"
                    label="Materials (1 per line)"
                    required
                    error={errors.story?.materials?.message}
                  >
                    <textarea
                      id="story-materials"
                      rows={4}
                      disabled={!canWrite}
                      value={materialsDraft}
                      onChange={(e) => {
                        setMaterialsDraft(e.target.value);
                        const list = e.target.value
                          .split('\n')
                          .map((s) => s.trim())
                          .filter(Boolean);
                        setValue('story.materials', list, {
                          shouldDirty: true,
                          shouldValidate: true,
                        });
                      }}
                      className={`${inputBaseClass} min-h-24`}
                    />
                  </FormField>

                  <FormField
                    id="story-details"
                    label="Design Details (1 per line)"
                    required
                    error={errors.story?.designDetails?.message}
                  >
                    <textarea
                      id="story-details"
                      rows={4}
                      disabled={!canWrite}
                      value={detailsDraft}
                      onChange={(e) => {
                        setDetailsDraft(e.target.value);
                        const list = e.target.value
                          .split('\n')
                          .map((s) => s.trim())
                          .filter(Boolean);
                        setValue('story.designDetails', list, {
                          shouldDirty: true,
                          shouldValidate: true,
                        });
                      }}
                      className={`${inputBaseClass} min-h-24`}
                    />
                  </FormField>
                </div>
              </div>

              {/* Live Exhibition Preview */}
              <div className="xl:col-span-2 bg-[#0E0F12] text-white p-5 space-y-4 self-start">
                <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#C8F000]">
                  Exhibition Story Preview
                </p>
                <p className="font-mono text-xs text-[#ECEAE4]/80">
                  {watchedStory?.kicker || 'Edition Kicker'}
                </p>
                <h3 className="font-display text-lg font-bold">
                  {watchedTitle || 'TRAK Silhouette'}
                </h3>
                <div className="space-y-3 text-xs text-[#ECEAE4]/90 leading-relaxed border-t border-white/15 pt-3">
                  <p>
                    <strong className="text-white block font-mono text-[10px] uppercase mb-0.5">
                      Origin
                    </strong>
                    {watchedStory?.origin}
                  </p>
                  <p>
                    <strong className="text-white block font-mono text-[10px] uppercase mb-0.5">
                      Inspiration
                    </strong>
                    {watchedStory?.inspiration}
                  </p>
                  <p>
                    <strong className="text-white block font-mono text-[10px] uppercase mb-0.5">
                      Construction
                    </strong>
                    {watchedStory?.construction}
                  </p>
                </div>
                {(watchedStory?.materials || []).length > 0 && (
                  <div className="border-t border-white/15 pt-3">
                    <p className="font-mono text-[10px] uppercase text-[#C8F000] mb-1.5">
                      Material Specs
                    </p>
                    <ul className="space-y-1 text-xs text-[#ECEAE4]/85 list-disc pl-4">
                      {(watchedStory?.materials || []).map((m, idx) => (
                        <li key={idx}>{m}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 6: COLLECTIONS & TAGS */}
          {activeTab === 'collections' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <FormField
                id="prod-collection"
                label="Assigned Capsule / Collection"
                required
                error={errors.collectionSlug?.message}
              >
                <Controller
                  control={control}
                  name="collectionSlug"
                  render={({ field }) => (
                    <Combobox
                      value={field.value}
                      onChange={(next) => field.onChange(next)}
                      options={collectionOptions}
                      ariaLabel="Select product collection"
                      disabled={!canWrite}
                    />
                  )}
                />
              </FormField>

              <FormField
                id="prod-tags"
                label="Catalog Tags (comma separated)"
                error={errors.tags?.message}
                hint="Used for editorial filtering and storefront search"
              >
                <input
                  id="prod-tags"
                  disabled={!canWrite}
                  value={tagsDraft}
                  onChange={(e) => {
                    setTagsDraft(e.target.value);
                    const tags = e.target.value
                      .split(',')
                      .map((t) => t.trim().toLowerCase())
                      .filter(Boolean);
                    setValue('tags', tags.slice(0, 12), { shouldDirty: true });
                  }}
                  placeholder="trail, leather, karachi"
                  className={`${inputBaseClass} font-mono`}
                />
              </FormField>

              <div className="lg:col-span-2 space-y-2">
                <p className="text-xs font-semibold text-[#0E0F12]">Quick Toggle Tags</p>
                <div className="flex flex-wrap gap-2">
                  {QUICK_TAGS.map((tag) => {
                    const active = (watchedTags || []).includes(tag);
                    return (
                      <button
                        key={tag}
                        type="button"
                        disabled={!canWrite}
                        onClick={() => {
                          const cur = watchedTags || [];
                          const next = active ? cur.filter((t) => t !== tag) : [...cur, tag];
                          setValue('tags', next, { shouldDirty: true });
                          setTagsDraft(next.join(', '));
                        }}
                        className={`min-h-9 px-3 text-xs font-mono border ${
                          active
                            ? 'bg-[#0E0F12] text-white border-[#0E0F12]'
                            : 'bg-white text-[#575A63] border-[#E2DFD7] hover:text-[#0E0F12]'
                        }`}
                      >
                        {active ? `✓ ${tag}` : `+ ${tag}`}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* TAB 7: SEO */}
          {activeTab === 'seo' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="space-y-4">
                <FormField
                  id="seo-title"
                  label="Meta Title"
                  error={errors.seo?.metaTitle?.message}
                  hint={`${(watchedSeo?.metaTitle || '').length}/70 characters (60 recommended)`}
                >
                  <input
                    id="seo-title"
                    disabled={!canWrite}
                    maxLength={70}
                    {...register('seo.metaTitle')}
                    placeholder={watchedTitle || 'TRAK Apex 01 — Architectural Court Shoe'}
                    className={inputBaseClass}
                  />
                </FormField>

                <FormField
                  id="seo-desc"
                  label="Meta Description"
                  error={errors.seo?.metaDescription?.message}
                  hint={`${(watchedSeo?.metaDescription || '').length}/170 characters (160 recommended)`}
                >
                  <textarea
                    id="seo-desc"
                    rows={3}
                    maxLength={170}
                    disabled={!canWrite}
                    {...register('seo.metaDescription')}
                    className={`${inputBaseClass} min-h-24`}
                  />
                </FormField>

                <FormField
                  id="seo-og"
                  label="OpenGraph Social Image URL"
                  hint="Defaults to primary exhibition photo if blank"
                >
                  <Select
                    id="seo-og"
                    disabled={!canWrite}
                    value={watchedSeo?.ogImage || ''}
                    onChange={(e) => setValue('seo.ogImage', e.target.value, { shouldDirty: true })}
                    options={[
                      { value: '', label: 'Use Primary Product Image' },
                      ...(watchedImages || []).map((img, i) => ({
                        value: img,
                        label: `Image #${i + 1}: ${img}`,
                      })),
                    ]}
                  />
                </FormField>
              </div>

              <div className="space-y-4">
                <div className="border border-[#E2DFD7] bg-[#F7F6F2] p-5 space-y-2">
                  <p className="font-mono text-[10px] uppercase tracking-wider text-[#575A63]">
                    Search Engine Result Snippet Preview
                  </p>
                  <div className="bg-white border border-[#E2DFD7] p-4 space-y-1">
                    <p className="text-[11px] font-mono text-[#15803D] truncate">
                      https://trak.pk/products/{watchedSlug || 'your-slug'}
                    </p>
                    <p className="text-base font-semibold text-[#1D4ED8] leading-snug">
                      {effectiveSeoTitle}
                    </p>
                    <p className="text-xs text-[#575A63] leading-relaxed line-clamp-2">
                      {effectiveSeoDesc}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      <ConfirmDialog
        open={leaveConfirmOpen}
        onClose={() => setLeaveConfirmOpen(false)}
        onConfirm={() => {
          setLeaveConfirmOpen(false);
          router.push('/products');
        }}
        title="Discard unsaved changes?"
        description="You have unpersisted edits in this product form. Leaving now will discard them."
        confirmLabel="Discard Changes"
        tone="danger"
      />

      <ConfirmDialog
        open={archiveConfirmOpen}
        onClose={() => setArchiveConfirmOpen(false)}
        onConfirm={handleArchive}
        title="Archive Product"
        description={`Archive "${initialProduct?.title || ''}"? It will be hidden from the live storefront while preserving past order snapshots.`}
        confirmLabel="Archive Product"
        tone="danger"
        busy={busyAction === 'archive'}
      />
    </form>
  );
}

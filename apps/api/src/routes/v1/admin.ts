import crypto from 'node:crypto';
import { Router, type Request } from 'express';
import mongoose from 'mongoose';
import {
  FULFILLMENT_STATUSES,
  STORE_CATEGORIES,
  cmsUpdateSchema,
  collectionUpsertSchema,
  discountCreateSchema,
  inventoryThresholdSchema,
  journalArticleUpsertSchema,
  orderRefundSchema,
  orderStatusUpdateSchema,
  pkrToPaisa,
  productBulkActionSchema,
  productCreateSchema,
  productCsvImportSchema,
  productUpdateSchema,
  staffUpdateSchema,
  stockAdjustmentSchema,
  storeSettingsSchema,
} from '@trak/shared';
import { cache } from '../../config/cache.js';
import { requireAdminAuth, requirePermission } from '../../middleware/auth.js';
import { AppError, asyncHandler } from '../../middleware/errorHandler.js';
import { rateLimit } from '../../middleware/security.js';
import { persistUploadedImage, uploadMiddleware } from '../../middleware/upload.js';
import { validateBody } from '../../middleware/validate.js';
import {
  AuditLogModel,
  CmsContentModel,
  CollectionModel,
  DiscountModel,
  OrderModel,
  PaymentModel,
  ProductModel,
  ShipmentModel,
  StockMovementModel,
  StoreSettingsModel,
  UserModel,
  VariantModel,
} from '../../models/index.js';
import { seedDatabase } from '../../seed/seedService.js';
import { getDefaultTemplateShowcase, getEmailPreviews } from '../../services/emailService.js';
import { refundOrderByAdmin, updateOrderByAdmin } from '../../services/orderService.js';
import { revalidateStorefront } from '../../services/revalidateService.js';

export const adminRouter = Router();

adminRouter.use(requireAdminAuth);

function escapeRegex(input: string): string {
  return input.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function assertNotDemoDestructive(req: Request, message: string): void {
  if (req.user?.role === 'DEMO_ADMIN') {
    throw new AppError(403, 'DEMO_ADMIN_RESTRICTED', message);
  }
}

async function logAudit(
  req: Request,
  action: string,
  resourceType: string,
  resourceId: string,
  details: Record<string, unknown> = {},
  before: Record<string, unknown> | null = null,
  after: Record<string, unknown> | null = null
) {
  if (!req.user) return;
  await AuditLogModel.create({
    actorId: req.user.sub,
    actorEmail: req.user.email,
    actorRole: req.user.role,
    action,
    resourceType,
    resourceId,
    before,
    after,
    details,
  });
}

function parseCsvLine(line: string): string[] {
  const result: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      result.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  result.push(cur.trim());
  return result;
}

// --- Dashboard ---

adminRouter.get(
  '/dashboard',
  requirePermission('dashboard:read'),
  asyncHandler(async (req, res) => {
    const fromParam = req.query.from ? new Date(String(req.query.from)) : null;
    const toParam = req.query.to ? new Date(String(req.query.to)) : null;
    const now = new Date();
    const toDate = toParam && !Number.isNaN(toParam.getTime()) ? toParam : now;
    const fromDate =
      fromParam && !Number.isNaN(fromParam.getTime())
        ? fromParam
        : new Date(toDate.getTime() - 29 * 86400 * 1000);

    const hasExplicitRange = Boolean(req.query.from || req.query.to);
    const orderFilter = hasExplicitRange
      ? { createdAt: { $gte: fromDate, $lte: toDate } }
      : {};

    const [orders, allOrders, lowStockVariants, totalProducts, totalCustomers, newCustomers] =
      await Promise.all([
        OrderModel.find(orderFilter).sort({ createdAt: -1 }).lean(),
        hasExplicitRange ? OrderModel.find({}).sort({ createdAt: -1 }).limit(10).lean() : Promise.resolve(null),
        VariantModel.find({ $expr: { $lte: ['$stock', '$lowStockThreshold'] } })
          .populate('productId', 'title slug')
          .sort({ stock: 1 })
          .limit(12)
          .lean(),
        ProductModel.countDocuments({ status: { $ne: 'ARCHIVED' } }),
        UserModel.countDocuments({ role: 'CUSTOMER' }),
        UserModel.countDocuments({
          role: 'CUSTOMER',
          createdAt: { $gte: fromDate, $lte: toDate },
        }),
      ]);

    const nonCancelled = orders.filter((o) => o.fulfillmentStatus !== 'CANCELLED');
    const revenuePaisa = nonCancelled.reduce((s, o) => s + o.totalPaisa, 0);
    const totalOrders = orders.length;
    const aovPaisa = nonCancelled.length > 0 ? Math.round(revenuePaisa / nonCancelled.length) : 0;

    // Best sellers aggregation
    const productSales = new Map<string, { title: string; units: number; revenuePaisa: number }>();
    for (const order of nonCancelled) {
      for (const item of order.items) {
        const key = String(item.productId);
        const prev = productSales.get(key) || { title: item.title, units: 0, revenuePaisa: 0 };
        prev.units += item.quantity;
        prev.revenuePaisa += item.lineTotalPaisa;
        productSales.set(key, prev);
      }
    }
    const bestSellers = Array.from(productSales.values())
      .sort((a, b) => b.units - a.units)
      .slice(0, 5);

    // Status breakdown
    const statusMap = new Map<string, number>();
    for (const s of FULFILLMENT_STATUSES) statusMap.set(s, 0);
    for (const o of orders) {
      statusMap.set(o.fulfillmentStatus, (statusMap.get(o.fulfillmentStatus) || 0) + 1);
    }
    const statusBreakdown = FULFILLMENT_STATUSES.map((status) => ({
      status,
      count: statusMap.get(status) || 0,
    }));

    // Daily revenue trend buckets covering requested range (capped between 10 and 90 days)
    const spanDays = Math.min(
      90,
      Math.max(10, Math.ceil((toDate.getTime() - fromDate.getTime()) / (86400 * 1000)) + 1)
    );
    const trendMap = new Map<string, { date: string; revenuePaisa: number; orders: number }>();
    for (let i = spanDays - 1; i >= 0; i--) {
      const d = new Date(toDate.getTime() - i * 86400 * 1000);
      const key = d.toISOString().slice(0, 10);
      trendMap.set(key, { date: key, revenuePaisa: 0, orders: 0 });
    }
    for (const order of nonCancelled) {
      const key = new Date(order.createdAt).toISOString().slice(0, 10);
      const bucket = trendMap.get(key);
      if (bucket) {
        bucket.revenuePaisa += order.totalPaisa;
        bucket.orders += 1;
      }
    }

    const recentSource = orders.length > 0 ? orders : allOrders || [];

    res.json({
      range: {
        from: fromDate.toISOString().slice(0, 10),
        to: toDate.toISOString().slice(0, 10),
      },
      metrics: {
        revenuePaisa,
        totalOrders,
        aovPaisa,
        totalProducts,
        totalCustomers,
        newCustomers,
        lowStockCount: lowStockVariants.length,
      },
      salesTrend: Array.from(trendMap.values()),
      statusBreakdown,
      bestSellers,
      lowStockAlerts: lowStockVariants.map((v) => ({
        id: String(v._id),
        sku: v.sku,
        colorName: v.colorName,
        sizeEu: v.sizeEu,
        stock: v.stock,
        lowStockThreshold: v.lowStockThreshold,
        productId: String((v.productId as unknown as { _id?: unknown })?._id || v.productId),
        productTitle:
          (v.productId as unknown as { title?: string })?.title || 'Unknown Product',
      })),
      recentOrders: recentSource.slice(0, 6).map((o) => ({
        id: String(o._id),
        orderNumber: o.orderNumber,
        customerName: o.shippingAddress.fullName,
        city: o.shippingAddress.city,
        totalPaisa: o.totalPaisa,
        paymentStatus: o.paymentStatus,
        fulfillmentStatus: o.fulfillmentStatus,
        createdAt: o.createdAt,
      })),
    });
  })
);

// --- Products CRUD, Slug Check, Bulk Actions, Duplicate & CSV ---

async function queryAdminProducts(query: Record<string, unknown>) {
  const q = String(query.q || '').trim();
  const status = String(query.status || '').trim();
  const category = String(query.category || '').trim();
  const collection = String(query.collection || '').trim();
  const stockState = String(query.stockState || '').trim();
  const sortKey = String(query.sort || 'newest');
  const sortOrder = String(query.order || 'desc') === 'asc' ? 1 : -1;

  const filter: Record<string, unknown> = {};
  if (status) filter.status = status;
  if (category) filter.category = category;
  if (collection) filter.collectionSlug = collection;
  if (q) {
    const regex = new RegExp(escapeRegex(q), 'i');
    filter.$or = [
      { title: regex },
      { slug: regex },
      { subtitle: regex },
      { tags: regex },
    ];
  }

  const [products, variants] = await Promise.all([
    ProductModel.find(filter).sort({ createdAt: -1 }).lean(),
    VariantModel.find({}).lean(),
  ]);

  const byProd = new Map<string, typeof variants>();
  for (const v of variants) {
    const pid = String(v.productId);
    const arr = byProd.get(pid) || [];
    arr.push(v);
    byProd.set(pid, arr);
  }

  let mapped = products.map((p) => {
    const pv = byProd.get(String(p._id)) || [];
    const totalStock = pv.reduce((s, v) => s + v.stock, 0);
    const lowStock = pv.some((v) => v.stock <= v.lowStockThreshold);
    return {
      ...p,
      id: String(p._id),
      totalStock,
      hasLowStock: lowStock,
      variants: pv.map((v) => ({ ...v, id: String(v._id) })),
    };
  });

  if (stockState === 'out_of_stock') {
    mapped = mapped.filter((p) => p.totalStock === 0);
  } else if (stockState === 'low_stock') {
    mapped = mapped.filter((p) => p.totalStock > 0 && p.hasLowStock);
  } else if (stockState === 'in_stock') {
    mapped = mapped.filter((p) => p.totalStock > 0);
  }

  mapped.sort((a, b) => {
    let cmp = 0;
    if (sortKey === 'title') cmp = a.title.localeCompare(b.title);
    else if (sortKey === 'price') cmp = a.pricePaisa - b.pricePaisa;
    else if (sortKey === 'stock') cmp = a.totalStock - b.totalStock;
    else cmp = new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
    return cmp * sortOrder;
  });

  return mapped;
}

adminRouter.get(
  '/products',
  requirePermission('products:read'),
  asyncHandler(async (req, res) => {
    const page = Math.max(1, Number(req.query.page || 1));
    const limit = Math.min(100, Math.max(1, Number(req.query.limit || 20)));
    const mapped = await queryAdminProducts(req.query as Record<string, unknown>);
    const total = mapped.length;
    const totalPages = Math.max(1, Math.ceil(total / limit));
    const start = (page - 1) * limit;
    const sliced = req.query.page || req.query.limit ? mapped.slice(start, start + limit) : mapped;

    res.json({
      products: sliced,
      pagination: { page, limit, total, totalPages },
    });
  })
);

adminRouter.get(
  '/products/slug-available',
  requirePermission('products:read'),
  asyncHandler(async (req, res) => {
    const slug = String(req.query.slug || '').trim().toLowerCase();
    const excludeId = String(req.query.excludeId || '').trim();
    if (!slug) {
      res.json({ available: false });
      return;
    }
    const existing = await ProductModel.findOne({ slug }).select('_id').lean();
    const available = !existing || (Boolean(excludeId) && String(existing._id) === excludeId);
    res.json({ available });
  })
);

adminRouter.get(
  '/products/export/csv',
  requirePermission('products:read'),
  asyncHandler(async (req, res) => {
    const products = await queryAdminProducts(req.query as Record<string, unknown>);
    const header = 'slug,title,category,collectionSlug,pricePkr,status,totalStock';
    const rows = products.map((p) => {
      const esc = (s: string) => `"${String(s).replaceAll('"', '""')}"`;
      return [
        esc(p.slug),
        esc(p.title),
        esc(p.category),
        esc(p.collectionSlug),
        Math.round(p.pricePaisa / 100),
        p.status,
        p.totalStock,
      ].join(',');
    });
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="trak-products.csv"');
    res.send([header, ...rows].join('\n'));
  })
);

adminRouter.post(
  '/products/import/csv',
  requirePermission('products:write'),
  validateBody(productCsvImportSchema),
  asyncHandler(async (req, res) => {
    const { csv, dryRun } = req.body as { csv: string; dryRun: boolean };
    const lines = csv.split(/\r?\n/).filter((l) => l.trim().length > 0);
    if (lines.length < 2) {
      throw new AppError(400, 'EMPTY_CSV', 'CSV must include header and at least one data row');
    }

    const errors: Array<{ row: number; slug: string; message: string }> = [];
    const previewRows: Array<{
      row: number;
      slug: string;
      title: string;
      category: string;
      collectionSlug: string;
      pricePkr: number;
      status: string;
      action: 'UPDATE' | 'SKIP_UNKNOWN' | 'ERROR';
      error?: string;
    }> = [];

    const validPlans: Array<{
      slug: string;
      title: string;
      category: string;
      collectionSlug: string;
      pricePaisa: number;
      status: 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';
    }> = [];

    const validStatuses = new Set(['DRAFT', 'PUBLISHED', 'ARCHIVED']);
    const validCategories = new Set<string>(STORE_CATEGORIES);

    for (let i = 1; i < lines.length; i++) {
      const line = lines[i];
      if (!line) continue;
      const cols = parseCsvLine(line);
      const [slugRaw = '', title = '', category = '', collectionSlug = '', pricePkrStr = '', statusRaw = 'PUBLISHED'] = cols;
      const slug = slugRaw.toLowerCase();
      const pricePkr = Number(pricePkrStr);
      const status = (statusRaw || 'PUBLISHED').toUpperCase();

      const rowErrors: string[] = [];
      if (!slug || !/^[a-z0-9-]+$/.test(slug)) rowErrors.push('Invalid slug format');
      if (!title || title.length < 3) rowErrors.push('Title must be at least 3 chars');
      if (category && !validCategories.has(category)) rowErrors.push(`Unknown category "${category}"`);
      if (!Number.isFinite(pricePkr) || pricePkr <= 0) rowErrors.push('Price PKR must be a positive number');
      if (!validStatuses.has(status)) rowErrors.push(`Invalid status "${status}"`);

      if (rowErrors.length > 0) {
        const msg = rowErrors.join('; ');
        errors.push({ row: i + 1, slug: slug || '(missing)', message: msg });
        previewRows.push({
          row: i + 1,
          slug: slug || '(missing)',
          title,
          category,
          collectionSlug,
          pricePkr: Number.isFinite(pricePkr) ? pricePkr : 0,
          status,
          action: 'ERROR',
          error: msg,
        });
        continue;
      }

      const existing = await ProductModel.findOne({ slug }).select('_id').lean();
      if (!existing) {
        const msg = `No existing product found with slug "${slug}"`;
        errors.push({ row: i + 1, slug, message: msg });
        previewRows.push({
          row: i + 1,
          slug,
          title,
          category,
          collectionSlug,
          pricePkr,
          status,
          action: 'SKIP_UNKNOWN',
          error: msg,
        });
        continue;
      }

      previewRows.push({
        row: i + 1,
        slug,
        title,
        category,
        collectionSlug,
        pricePkr,
        status,
        action: 'UPDATE',
      });
      validPlans.push({
        slug,
        title,
        category,
        collectionSlug,
        pricePaisa: pkrToPaisa(pricePkr),
        status: status as 'DRAFT' | 'PUBLISHED' | 'ARCHIVED',
      });
    }

    if (dryRun) {
      res.json({
        ok: errors.length === 0,
        dryRun: true,
        summary: {
          totalRows: previewRows.length,
          validRows: validPlans.length,
          errorRows: errors.length,
        },
        rows: previewRows,
        errors,
      });
      return;
    }

    let updated = 0;
    for (const plan of validPlans) {
      const existing = await ProductModel.findOne({ slug: plan.slug });
      if (!existing) continue;
      existing.title = plan.title;
      if (plan.category) existing.category = plan.category;
      if (plan.collectionSlug) existing.collectionSlug = plan.collectionSlug;
      existing.pricePaisa = plan.pricePaisa;
      existing.status = plan.status;
      await existing.save();
      updated++;
    }

    await cache.delPrefix('catalog:');
    await revalidateStorefront({ tags: ['products', 'collections'], paths: ['/', '/shop'] });
    await logAudit(req, 'CSV_IMPORT', 'PRODUCT', 'bulk', {
      updated,
      errorCount: errors.length,
    });

    res.json({ ok: true, dryRun: false, updated, errors });
  })
);

adminRouter.post(
  '/products/bulk',
  requirePermission('products:write'),
  validateBody(productBulkActionSchema),
  asyncHandler(async (req, res) => {
    const { ids, action, collectionSlug } = req.body as {
      ids: string[];
      action: 'PUBLISH' | 'UNPUBLISH' | 'ARCHIVE' | 'ASSIGN_COLLECTION';
      collectionSlug?: string;
    };

    if (action === 'ARCHIVE') {
      assertNotDemoDestructive(req, 'Demo Admin cannot perform destructive archive actions');
    }
    if (action === 'ASSIGN_COLLECTION' && !collectionSlug) {
      throw new AppError(400, 'COLLECTION_REQUIRED', 'collectionSlug is required');
    }

    const objectIds = ids.filter((id) => mongoose.Types.ObjectId.isValid(id));
    if (objectIds.length === 0) {
      throw new AppError(400, 'INVALID_IDS', 'No valid product IDs supplied');
    }

    const updateDoc: Record<string, unknown> =
      action === 'PUBLISH'
        ? { status: 'PUBLISHED' }
        : action === 'UNPUBLISH'
          ? { status: 'DRAFT' }
          : action === 'ARCHIVE'
            ? { status: 'ARCHIVED' }
            : { collectionSlug };

    const affected = await ProductModel.find({ _id: { $in: objectIds } })
      .select('slug status collectionSlug')
      .lean();
    await ProductModel.updateMany({ _id: { $in: objectIds } }, { $set: updateDoc });

    await cache.delPrefix('catalog:');
    await revalidateStorefront({
      tags: ['products', 'collections', ...affected.map((a) => `product-${a.slug}`)],
      paths: ['/', '/shop', ...affected.map((a) => `/products/${a.slug}`)],
    });
    await logAudit(
      req,
      `PRODUCT_BULK_${action}`,
      'PRODUCT',
      `${objectIds.length}-items`,
      { ids: objectIds, action, collectionSlug },
      { count: affected.length, statuses: affected.map((a) => a.status) },
      updateDoc
    );

    res.json({ ok: true, modifiedCount: affected.length });
  })
);

adminRouter.post(
  '/products',
  requirePermission('products:write'),
  validateBody(productCreateSchema),
  asyncHandler(async (req, res) => {
    const { variants, ...prodData } = req.body;
    const product = await ProductModel.create(prodData);
    const createdVariants = await VariantModel.insertMany(
      (variants as Array<Record<string, unknown>>).map((v) => ({
        ...v,
        productId: product._id,
      }))
    );

    await StockMovementModel.insertMany(
      createdVariants.map((v) => ({
        variantId: v._id,
        productId: product._id,
        sku: v.sku,
        delta: v.stock,
        previousStock: 0,
        newStock: v.stock,
        reason: 'RESTOCK',
        note: 'Initial product creation',
        actorEmail: req.user!.email,
      }))
    );

    await cache.delPrefix('catalog:');
    await revalidateStorefront({
      tags: ['products', 'collections', `product-${product.slug}`],
      paths: ['/', '/shop', `/products/${product.slug}`],
    });
    await logAudit(
      req,
      'PRODUCT_CREATED',
      'PRODUCT',
      String(product._id),
      { slug: product.slug },
      null,
      { title: product.title, slug: product.slug, status: product.status, pricePaisa: product.pricePaisa }
    );

    res.status(201).json({
      product: {
        ...product.toObject(),
        id: String(product._id),
        variants: createdVariants.map((v) => ({ ...v.toObject(), id: String(v._id) })),
      },
    });
  })
);

adminRouter.get(
  '/products/:id',
  requirePermission('products:read'),
  asyncHandler(async (req, res) => {
    const id = String(req.params.id || '');
    if (!mongoose.Types.ObjectId.isValid(id)) {
      throw new AppError(400, 'INVALID_ID', 'Invalid product ID');
    }
    const product = await ProductModel.findById(id).lean();
    if (!product) throw new AppError(404, 'PRODUCT_NOT_FOUND', 'Product not found');
    const variants = await VariantModel.find({ productId: product._id })
      .sort({ colorName: 1, sizeEu: 1 })
      .lean();
    res.json({
      product: {
        ...product,
        id: String(product._id),
        totalStock: variants.reduce((s, v) => s + v.stock, 0),
        variants: variants.map((v) => ({ ...v, id: String(v._id) })),
      },
    });
  })
);

adminRouter.patch(
  '/products/:id',
  requirePermission('products:write'),
  validateBody(productUpdateSchema),
  asyncHandler(async (req, res) => {
    const id = String(req.params.id || '');
    if (!mongoose.Types.ObjectId.isValid(id)) {
      throw new AppError(400, 'INVALID_ID', 'Invalid product ID');
    }
    const existing = await ProductModel.findById(id).lean();
    if (!existing) throw new AppError(404, 'PRODUCT_NOT_FOUND', 'Product not found');

    const { variants, ...prodUpdates } = req.body;
    const product = await ProductModel.findByIdAndUpdate(
      id,
      { $set: prodUpdates },
      { new: true }
    );
    if (!product) throw new AppError(404, 'PRODUCT_NOT_FOUND', 'Product not found');

    if (Array.isArray(variants) && variants.length > 0) {
      for (const v of variants as Array<{
        sku: string;
        colorName: string;
        colorHex: string;
        sizeEu: number;
        stock: number;
        lowStockThreshold?: number;
        priceOverridePaisa?: number | null;
      }>) {
        await VariantModel.findOneAndUpdate(
          { productId: product._id, sku: v.sku.toUpperCase() },
          {
            $set: {
              colorName: v.colorName,
              colorHex: v.colorHex,
              sizeEu: v.sizeEu,
              stock: v.stock,
              lowStockThreshold: v.lowStockThreshold ?? 4,
              priceOverridePaisa: v.priceOverridePaisa ?? null,
            },
          },
          { upsert: true }
        );
      }
    }

    const updatedVariants = await VariantModel.find({ productId: product._id }).lean();

    await cache.delPrefix('catalog:');
    await revalidateStorefront({
      tags: ['products', 'collections', `product-${product.slug}`],
      paths: ['/', '/shop', `/products/${product.slug}`],
    });
    await logAudit(
      req,
      'PRODUCT_UPDATED',
      'PRODUCT',
      String(product._id),
      { fields: Object.keys(prodUpdates) },
      { title: existing.title, pricePaisa: existing.pricePaisa, status: existing.status },
      { title: product.title, pricePaisa: product.pricePaisa, status: product.status }
    );

    res.json({
      product: {
        ...product.toObject(),
        id: String(product._id),
        variants: updatedVariants.map((v) => ({ ...v, id: String(v._id) })),
      },
    });
  })
);

adminRouter.post(
  '/products/:id/duplicate',
  requirePermission('products:write'),
  asyncHandler(async (req, res) => {
    const id = String(req.params.id || '');
    if (!mongoose.Types.ObjectId.isValid(id)) {
      throw new AppError(400, 'INVALID_ID', 'Invalid product ID');
    }
    const source = await ProductModel.findById(id).lean();
    if (!source) throw new AppError(404, 'PRODUCT_NOT_FOUND', 'Product not found');
    const sourceVariants = await VariantModel.find({ productId: source._id }).lean();

    const suffix = crypto.randomBytes(2).toString('hex');
    const newSlug = `${source.slug}-copy-${suffix}`;
    const cloned = await ProductModel.create({
      title: `${source.title} (Copy)`,
      slug: newSlug,
      subtitle: source.subtitle,
      description: source.description,
      category: source.category,
      collectionSlug: source.collectionSlug,
      tags: source.tags,
      pricePaisa: source.pricePaisa,
      compareAtPricePaisa: source.compareAtPricePaisa,
      saleStartsAt: source.saleStartsAt,
      saleEndsAt: source.saleEndsAt,
      images: source.images,
      imageAlts: source.imageAlts || [],
      status: 'DRAFT',
      isNewArrival: false,
      isFeatured: false,
      dropEndsAt: source.dropEndsAt,
      story: source.story,
      seo: source.seo,
    });

    const clonedVariants = await VariantModel.insertMany(
      sourceVariants.map((v, idx) => ({
        productId: cloned._id,
        sku: `${v.sku}-${suffix.toUpperCase()}-${idx + 1}`,
        colorName: v.colorName,
        colorHex: v.colorHex,
        sizeEu: v.sizeEu,
        stock: v.stock,
        lowStockThreshold: v.lowStockThreshold,
        priceOverridePaisa: v.priceOverridePaisa ?? null,
      }))
    );

    await logAudit(req, 'PRODUCT_DUPLICATED', 'PRODUCT', String(cloned._id), {
      sourceId: String(source._id),
      slug: newSlug,
    });

    res.status(201).json({
      product: {
        ...cloned.toObject(),
        id: String(cloned._id),
        variants: clonedVariants.map((v) => ({ ...v.toObject(), id: String(v._id) })),
      },
    });
  })
);

adminRouter.delete(
  '/products/:id',
  requirePermission('products:write'),
  asyncHandler(async (req, res) => {
    assertNotDemoDestructive(req, 'Demo Admin cannot perform destructive archive actions');
    const id = String(req.params.id || '');
    const beforeDoc = await ProductModel.findById(id).lean();
    if (!beforeDoc) throw new AppError(404, 'PRODUCT_NOT_FOUND', 'Product not found');
    const product = await ProductModel.findByIdAndUpdate(
      id,
      { $set: { status: 'ARCHIVED' } },
      { new: true }
    );
    if (!product) throw new AppError(404, 'PRODUCT_NOT_FOUND', 'Product not found');
    await cache.delPrefix('catalog:');
    await revalidateStorefront({
      tags: ['products', 'collections', `product-${product.slug}`],
      paths: ['/', '/shop', `/products/${product.slug}`],
    });
    await logAudit(
      req,
      'PRODUCT_ARCHIVED',
      'PRODUCT',
      String(product._id),
      { slug: product.slug },
      { status: beforeDoc.status },
      { status: 'ARCHIVED' }
    );
    res.json({ ok: true });
  })
);

adminRouter.post(
  '/uploads',
  requirePermission('products:write'),
  rateLimit({ keyPrefix: 'admin_upload', windowSeconds: 60, maxRequests: 12 }),
  uploadMiddleware.single('file'),
  asyncHandler(async (req, res) => {
    if (req.user?.role === 'DEMO_ADMIN' && req.file && req.file.size > 1024 * 1024) {
      throw new AppError(403, 'DEMO_UPLOAD_LIMIT', 'Demo Admin uploads are capped at 1 MB');
    }
    if (!req.file) throw new AppError(400, 'NO_FILE', 'Image file is required');
    const result = await persistUploadedImage(req.file);
    await logAudit(req, 'IMAGE_UPLOADED', 'MEDIA', result.url, { provider: result.provider });
    res.status(201).json(result);
  })
);

// --- Inventory & Stock Movements ---

adminRouter.get(
  '/inventory',
  requirePermission('products:read'),
  asyncHandler(async (req, res) => {
    const q = String(req.query.q || '').trim().toLowerCase();
    const stockState = String(req.query.stockState || 'all');
    const sortKey = String(req.query.sort || 'stock');
    const sortOrder = String(req.query.order || 'asc') === 'desc' ? -1 : 1;
    const page = Math.max(1, Number(req.query.page || 1));
    const limit = Math.min(200, Math.max(1, Number(req.query.limit || 50)));

    const variants = await VariantModel.find({})
      .populate('productId', 'title slug status')
      .lean();

    let rows = variants.map((v) => {
      const prod = v.productId as unknown as { _id?: unknown; title?: string; slug?: string; status?: string };
      return {
        id: String(v._id),
        productId: String(prod?._id || v.productId),
        sku: v.sku,
        colorName: v.colorName,
        colorHex: v.colorHex,
        sizeEu: v.sizeEu,
        stock: v.stock,
        lowStockThreshold: v.lowStockThreshold,
        priceOverridePaisa: v.priceOverridePaisa ?? null,
        productTitle: prod?.title || 'Product',
        productSlug: prod?.slug || '',
        productStatus: prod?.status || 'PUBLISHED',
      };
    });

    if (q) {
      rows = rows.filter(
        (r) =>
          r.sku.toLowerCase().includes(q) ||
          r.productTitle.toLowerCase().includes(q) ||
          r.colorName.toLowerCase().includes(q)
      );
    }

    if (stockState === 'out') rows = rows.filter((r) => r.stock === 0);
    else if (stockState === 'low') rows = rows.filter((r) => r.stock > 0 && r.stock <= r.lowStockThreshold);
    else if (stockState === 'healthy') rows = rows.filter((r) => r.stock > r.lowStockThreshold);

    rows.sort((a, b) => {
      let cmp = 0;
      if (sortKey === 'sku') cmp = a.sku.localeCompare(b.sku);
      else if (sortKey === 'title') cmp = a.productTitle.localeCompare(b.productTitle);
      else cmp = a.stock - b.stock;
      return cmp * sortOrder;
    });

    const total = rows.length;
    const totalPages = Math.max(1, Math.ceil(total / limit));
    const start = (page - 1) * limit;
    const sliced = req.query.page || req.query.limit ? rows.slice(start, start + limit) : rows;

    res.json({
      variants: sliced,
      pagination: { page, limit, total, totalPages },
    });
  })
);

adminRouter.get(
  '/inventory/export/csv',
  requirePermission('products:read'),
  asyncHandler(async (_req, res) => {
    const variants = await VariantModel.find({})
      .populate('productId', 'title slug')
      .sort({ stock: 1 })
      .lean();
    const header = 'sku,productTitle,colorName,sizeEu,stock,lowStockThreshold';
    const rows = variants.map((v) => {
      const esc = (s: string) => `"${String(s).replaceAll('"', '""')}"`;
      const title = (v.productId as unknown as { title?: string })?.title || 'Product';
      return [esc(v.sku), esc(title), esc(v.colorName), v.sizeEu, v.stock, v.lowStockThreshold].join(',');
    });
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="trak-inventory.csv"');
    res.send([header, ...rows].join('\n'));
  })
);

adminRouter.post(
  '/inventory/adjust',
  requirePermission('inventory:write'),
  validateBody(stockAdjustmentSchema),
  asyncHandler(async (req, res) => {
    const { variantId, delta, reason, note } = req.body;
    if (!mongoose.Types.ObjectId.isValid(variantId)) {
      throw new AppError(400, 'INVALID_ID', 'Invalid variant ID');
    }
    const filter =
      delta < 0
        ? { _id: variantId, stock: { $gte: Math.abs(delta) } }
        : { _id: variantId };

    const updated = await VariantModel.findOneAndUpdate(
      filter,
      { $inc: { stock: delta } },
      { new: true }
    );
    if (!updated) {
      throw new AppError(409, 'NEGATIVE_STOCK_BLOCKED', 'Adjustment would drop stock below zero');
    }

    const previousStock = updated.stock - delta;
    await StockMovementModel.create({
      variantId: updated._id,
      productId: updated.productId,
      sku: updated.sku,
      delta,
      previousStock,
      newStock: updated.stock,
      reason,
      note,
      actorEmail: req.user!.email,
    });

    const prod = await ProductModel.findById(updated.productId).select('slug').lean();
    await cache.delPrefix('catalog:');
    await revalidateStorefront({
      tags: ['products', ...(prod ? [`product-${prod.slug}`] : [])],
      paths: ['/shop', ...(prod ? [`/products/${prod.slug}`] : [])],
    });
    await logAudit(
      req,
      'STOCK_ADJUSTED',
      'VARIANT',
      updated.sku,
      { delta, reason, note },
      { stock: previousStock },
      { stock: updated.stock }
    );
    res.json({ variant: { ...updated.toObject(), id: String(updated._id) } });
  })
);

adminRouter.patch(
  '/inventory/:variantId/threshold',
  requirePermission('inventory:write'),
  validateBody(inventoryThresholdSchema),
  asyncHandler(async (req, res) => {
    const variantId = String(req.params.variantId || '');
    if (!mongoose.Types.ObjectId.isValid(variantId)) {
      throw new AppError(400, 'INVALID_ID', 'Invalid variant ID');
    }
    const existing = await VariantModel.findById(variantId).lean();
    if (!existing) throw new AppError(404, 'VARIANT_NOT_FOUND', 'Variant not found');
    const updated = await VariantModel.findByIdAndUpdate(
      variantId,
      { $set: { lowStockThreshold: req.body.lowStockThreshold } },
      { new: true }
    );
    if (!updated) throw new AppError(404, 'VARIANT_NOT_FOUND', 'Variant not found');
    await logAudit(
      req,
      'THRESHOLD_UPDATED',
      'VARIANT',
      updated.sku,
      { lowStockThreshold: updated.lowStockThreshold },
      { lowStockThreshold: existing.lowStockThreshold },
      { lowStockThreshold: updated.lowStockThreshold }
    );
    res.json({ variant: { ...updated.toObject(), id: String(updated._id) } });
  })
);

adminRouter.get(
  '/inventory/movements',
  requirePermission('products:read'),
  asyncHandler(async (req, res) => {
    const variantId = String(req.query.variantId || '').trim();
    const sku = String(req.query.sku || '').trim().toUpperCase();
    const page = Math.max(1, Number(req.query.page || 1));
    const limit = Math.min(100, Math.max(1, Number(req.query.limit || 60)));

    const filter: Record<string, unknown> = {};
    if (variantId && mongoose.Types.ObjectId.isValid(variantId)) {
      filter.variantId = new mongoose.Types.ObjectId(variantId);
    }
    if (sku) filter.sku = sku;

    const [movements, total] = await Promise.all([
      StockMovementModel.find(filter)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      StockMovementModel.countDocuments(filter),
    ]);

    res.json({
      movements: movements.map((m) => ({ ...m, id: String(m._id) })),
      pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
    });
  })
);

// --- Orders & Refunds ---

adminRouter.get(
  '/orders',
  requirePermission('orders:read'),
  asyncHandler(async (req, res) => {
    const status = String(req.query.status || '').trim();
    const paymentStatus = String(req.query.paymentStatus || '').trim();
    const paymentMethod = String(req.query.paymentMethod || '').trim();
    const city = String(req.query.city || '').trim();
    const from = req.query.from ? new Date(String(req.query.from)) : null;
    const to = req.query.to ? new Date(String(req.query.to)) : null;
    const q = String(req.query.q || '').trim();
    const sortKey = String(req.query.sort || 'createdAt');
    const sortOrder = String(req.query.order || 'desc') === 'asc' ? 1 : -1;
    const page = Math.max(1, Number(req.query.page || 1));
    const limit = Math.min(100, Math.max(1, Number(req.query.limit || 20)));

    const filter: Record<string, unknown> = {};
    if (status) filter.fulfillmentStatus = status;
    if (paymentStatus) filter.paymentStatus = paymentStatus;
    if (paymentMethod) filter.paymentMethod = paymentMethod;
    if (city) filter['shippingAddress.city'] = new RegExp(`^${escapeRegex(city)}$`, 'i');
    if ((from && !Number.isNaN(from.getTime())) || (to && !Number.isNaN(to.getTime()))) {
      const range: Record<string, Date> = {};
      if (from && !Number.isNaN(from.getTime())) range.$gte = from;
      if (to && !Number.isNaN(to.getTime())) {
        const end = new Date(to);
        end.setHours(23, 59, 59, 999);
        range.$lte = end;
      }
      filter.createdAt = range;
    }
    if (q) {
      const regex = new RegExp(escapeRegex(q), 'i');
      filter.$or = [
        { orderNumber: regex },
        { guestEmail: regex },
        { 'shippingAddress.fullName': regex },
        { 'shippingAddress.phone': regex },
        { trackingNumber: regex },
      ];
    }

    const sortSpec: Record<string, 1 | -1> =
      sortKey === 'totalPaisa'
        ? { totalPaisa: sortOrder }
        : sortKey === 'orderNumber'
          ? { orderNumber: sortOrder }
          : { createdAt: sortOrder };

    const skip = (page - 1) * limit;
    const [orders, total] = await Promise.all([
      OrderModel.find(filter).sort(sortSpec).skip(skip).limit(limit).lean(),
      OrderModel.countDocuments(filter),
    ]);
    res.json({
      orders: orders.map((o) => ({ ...o, id: String(o._id) })),
      pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
    });
  })
);

adminRouter.get(
  '/orders/:id',
  requirePermission('orders:read'),
  asyncHandler(async (req, res) => {
    const id = String(req.params.id || '');
    if (!mongoose.Types.ObjectId.isValid(id)) {
      throw new AppError(400, 'INVALID_ID', 'Invalid order ID');
    }
    const order = await OrderModel.findById(id).lean();
    if (!order) throw new AppError(404, 'ORDER_NOT_FOUND', 'Order not found');
    const [shipment, payment] = await Promise.all([
      ShipmentModel.findOne({ orderId: order._id }).lean(),
      PaymentModel.findOne({ orderId: order._id }).lean(),
    ]);
    res.json({ order: { ...order, id: String(order._id) }, shipment, payment });
  })
);

adminRouter.patch(
  '/orders/:id',
  requirePermission('orders:write'),
  validateBody(orderStatusUpdateSchema),
  asyncHandler(async (req, res) => {
    if (req.body.fulfillmentStatus === 'CANCELLED') {
      assertNotDemoDestructive(req, 'Demo Admin cannot perform destructive order cancellations');
    }
    const id = String(req.params.id || '');
    const beforeDoc = await OrderModel.findById(id).lean();
    if (!beforeDoc) throw new AppError(404, 'ORDER_NOT_FOUND', 'Order not found');

    const updated = await updateOrderByAdmin(id, req.body, req.user!.email);
    await logAudit(
      req,
      'ORDER_UPDATED',
      'ORDER',
      updated.orderNumber,
      req.body,
      {
        fulfillmentStatus: beforeDoc.fulfillmentStatus,
        paymentStatus: beforeDoc.paymentStatus,
        trackingNumber: beforeDoc.trackingNumber,
      },
      {
        fulfillmentStatus: updated.fulfillmentStatus,
        paymentStatus: updated.paymentStatus,
        trackingNumber: updated.trackingNumber,
      }
    );
    res.json({ order: { ...updated, id: String(updated._id) } });
  })
);

adminRouter.post(
  '/orders/:id/refund',
  requirePermission('orders:write'),
  validateBody(orderRefundSchema),
  asyncHandler(async (req, res) => {
    assertNotDemoDestructive(req, 'Demo Admin cannot issue destructive payment refunds');
    const id = String(req.params.id || '');
    if (!mongoose.Types.ObjectId.isValid(id)) {
      throw new AppError(400, 'INVALID_ID', 'Invalid order ID');
    }
    const result = await refundOrderByAdmin(id, req.body, req.user!.email);
    await logAudit(
      req,
      'ORDER_REFUNDED',
      'ORDER',
      result.order.orderNumber,
      { amountPaisa: result.refundAmountPaisa, reason: req.body.reason },
      result.before,
      result.after
    );
    res.json({
      order: { ...result.order, id: String(result.order._id) },
      refundAmountPaisa: result.refundAmountPaisa,
      fullyRefunded: result.fullyRefunded,
    });
  })
);

// --- Customers ---

adminRouter.get(
  '/customers',
  requirePermission('customers:read'),
  asyncHandler(async (req, res) => {
    const q = String(req.query.q || '').trim().toLowerCase();
    const page = Math.max(1, Number(req.query.page || 1));
    const limit = Math.min(100, Math.max(1, Number(req.query.limit || 25)));

    const [customers, orders] = await Promise.all([
      UserModel.find({ role: 'CUSTOMER' })
        .select('name email phone savedAddresses notes createdAt')
        .sort({ createdAt: -1 })
        .lean(),
      OrderModel.find({}).select('userId guestEmail totalPaisa createdAt').lean(),
    ]);

    let rows = customers.map((c) => {
      const custOrders = orders.filter(
        (o) => String(o.userId) === String(c._id) || o.guestEmail === c.email
      );
      return {
        ...c,
        id: String(c._id),
        orderCount: custOrders.length,
        totalSpentPaisa: custOrders.reduce((s, o) => s + o.totalPaisa, 0),
      };
    });

    if (q) {
      rows = rows.filter(
        (c) =>
          c.name.toLowerCase().includes(q) ||
          c.email.toLowerCase().includes(q) ||
          String(c.phone || '').toLowerCase().includes(q)
      );
    }

    const total = rows.length;
    const totalPages = Math.max(1, Math.ceil(total / limit));
    const start = (page - 1) * limit;
    const sliced = req.query.page || req.query.limit ? rows.slice(start, start + limit) : rows;

    res.json({
      customers: sliced,
      pagination: { page, limit, total, totalPages },
    });
  })
);

adminRouter.get(
  '/customers/:id',
  requirePermission('customers:read'),
  asyncHandler(async (req, res) => {
    const id = String(req.params.id || '');
    if (!mongoose.Types.ObjectId.isValid(id)) {
      throw new AppError(400, 'INVALID_ID', 'Invalid customer ID');
    }
    const customer = await UserModel.findOne({ _id: id, role: 'CUSTOMER' })
      .select('name email phone savedAddresses notes createdAt updatedAt')
      .lean();
    if (!customer) throw new AppError(404, 'CUSTOMER_NOT_FOUND', 'Customer not found');

    const orders = await OrderModel.find({
      $or: [{ userId: customer._id }, { guestEmail: customer.email }],
    })
      .sort({ createdAt: -1 })
      .lean();

    res.json({
      customer: { ...customer, id: String(customer._id) },
      orders: orders.map((o) => ({ ...o, id: String(o._id) })),
      stats: {
        orderCount: orders.length,
        totalSpentPaisa: orders.reduce((s, o) => s + o.totalPaisa, 0),
        lastOrderAt: orders[0]?.createdAt ?? null,
      },
    });
  })
);

adminRouter.post(
  '/customers/:id/notes',
  requirePermission('customers:write'),
  asyncHandler(async (req, res) => {
    const note = String(req.body.note || '').trim();
    if (!note) throw new AppError(400, 'EMPTY_NOTE', 'Note text is required');
    const user = await UserModel.findByIdAndUpdate(
      req.params.id,
      { $push: { notes: `${new Date().toISOString().slice(0, 10)}: ${note}` } },
      { new: true }
    ).select('notes');
    if (!user) throw new AppError(404, 'CUSTOMER_NOT_FOUND', 'Customer not found');
    await logAudit(req, 'CUSTOMER_NOTE_ADDED', 'USER', String(req.params.id || ''), { note });
    res.json({ notes: user.notes });
  })
);

// --- Collections & Drops ---

adminRouter.get(
  '/collections',
  requirePermission('dashboard:read'),
  asyncHandler(async (_req, res) => {
    const [collections, productCounts] = await Promise.all([
      CollectionModel.find({}).sort({ sortOrder: 1 }).lean(),
      ProductModel.aggregate<{ _id: string; count: number }>([
        { $group: { _id: '$collectionSlug', count: { $sum: 1 } } },
      ]),
    ]);
    const countMap = new Map(productCounts.map((c) => [c._id, c.count]));
    res.json({
      collections: collections.map((c) => ({
        ...c,
        id: String(c._id),
        productCount: countMap.get(c.slug) || 0,
      })),
    });
  })
);

adminRouter.post(
  '/collections',
  requirePermission('cms:write'),
  validateBody(collectionUpsertSchema),
  asyncHandler(async (req, res) => {
    const existing = await CollectionModel.findOne({ slug: req.body.slug }).lean();
    if (existing) {
      throw new AppError(409, 'COLLECTION_EXISTS', 'A collection with this slug already exists');
    }
    const created = await CollectionModel.create({
      ...req.body,
      dropStartsAt: req.body.dropStartsAt ? new Date(req.body.dropStartsAt) : null,
      dropEndsAt: req.body.dropEndsAt ? new Date(req.body.dropEndsAt) : null,
    });
    await cache.delPrefix('catalog:');
    await revalidateStorefront({ tags: ['collections', 'products'], paths: ['/', '/shop', '/drops'] });
    await logAudit(req, 'COLLECTION_CREATED', 'COLLECTION', created.slug, { title: created.title });
    res.status(201).json({ collection: { ...created.toObject(), id: String(created._id) } });
  })
);

adminRouter.patch(
  '/collections/:id',
  requirePermission('cms:write'),
  validateBody(collectionUpsertSchema.partial()),
  asyncHandler(async (req, res) => {
    const id = String(req.params.id || '');
    if (!mongoose.Types.ObjectId.isValid(id)) {
      throw new AppError(400, 'INVALID_ID', 'Invalid collection ID');
    }
    const before = await CollectionModel.findById(id).lean();
    if (!before) throw new AppError(404, 'COLLECTION_NOT_FOUND', 'Collection not found');

    const patch: Record<string, unknown> = { ...req.body };
    if (req.body.dropStartsAt !== undefined) {
      patch.dropStartsAt = req.body.dropStartsAt ? new Date(req.body.dropStartsAt) : null;
    }
    if (req.body.dropEndsAt !== undefined) {
      patch.dropEndsAt = req.body.dropEndsAt ? new Date(req.body.dropEndsAt) : null;
    }

    const updated = await CollectionModel.findByIdAndUpdate(id, { $set: patch }, { new: true });
    if (!updated) throw new AppError(404, 'COLLECTION_NOT_FOUND', 'Collection not found');
    await cache.delPrefix('catalog:');
    await revalidateStorefront({ tags: ['collections', 'products'], paths: ['/', '/shop', '/drops'] });
    await logAudit(
      req,
      'COLLECTION_UPDATED',
      'COLLECTION',
      updated.slug,
      { fields: Object.keys(req.body) },
      { title: before.title, isDrop: before.isDrop },
      { title: updated.title, isDrop: updated.isDrop }
    );
    res.json({ collection: { ...updated.toObject(), id: String(updated._id) } });
  })
);

adminRouter.delete(
  '/collections/:id',
  requirePermission('cms:write'),
  asyncHandler(async (req, res) => {
    assertNotDemoDestructive(req, 'Demo Admin cannot delete collections');
    const id = String(req.params.id || '');
    if (!mongoose.Types.ObjectId.isValid(id)) {
      throw new AppError(400, 'INVALID_ID', 'Invalid collection ID');
    }
    const deleted = await CollectionModel.findByIdAndDelete(id).lean();
    if (!deleted) throw new AppError(404, 'COLLECTION_NOT_FOUND', 'Collection not found');
    await cache.delPrefix('catalog:');
    await revalidateStorefront({ tags: ['collections'], paths: ['/', '/shop', '/drops'] });
    await logAudit(req, 'COLLECTION_DELETED', 'COLLECTION', deleted.slug);
    res.json({ ok: true });
  })
);

// --- Journal Articles ---

adminRouter.get(
  '/journal',
  requirePermission('dashboard:read'),
  asyncHandler(async (_req, res) => {
    const cms = await CmsContentModel.findOne({ key: 'global' }).lean();
    res.json({ articles: cms?.journalArticles || [] });
  })
);

adminRouter.post(
  '/journal',
  requirePermission('cms:write'),
  validateBody(journalArticleUpsertSchema),
  asyncHandler(async (req, res) => {
    const cms = await CmsContentModel.findOne({ key: 'global' });
    if (!cms) throw new AppError(404, 'CMS_NOT_FOUND', 'CMS record missing');
    if (cms.journalArticles.some((a) => a.slug === req.body.slug)) {
      throw new AppError(409, 'ARTICLE_EXISTS', 'An article with this slug already exists');
    }
    cms.journalArticles.unshift(req.body);
    await cms.save();
    await cache.delPrefix('cms:');
    await revalidateStorefront({ tags: ['cms'], paths: ['/', '/journal', `/journal/${req.body.slug}`] });
    await logAudit(req, 'JOURNAL_CREATED', 'JOURNAL', req.body.slug, { title: req.body.title });
    res.status(201).json({ article: req.body });
  })
);

adminRouter.patch(
  '/journal/:slug',
  requirePermission('cms:write'),
  validateBody(journalArticleUpsertSchema.partial()),
  asyncHandler(async (req, res) => {
    const slug = String(req.params.slug || '').toLowerCase();
    const cms = await CmsContentModel.findOne({ key: 'global' });
    if (!cms) throw new AppError(404, 'CMS_NOT_FOUND', 'CMS record missing');
    const idx = cms.journalArticles.findIndex((a) => a.slug === slug);
    if (idx === -1) throw new AppError(404, 'ARTICLE_NOT_FOUND', 'Journal article not found');
    const existing = cms.journalArticles[idx]!;
    const updated = {
      ...JSON.parse(JSON.stringify(existing)),
      ...req.body,
      slug,
    };
    cms.journalArticles[idx] = updated;
    await cms.save();
    await cache.delPrefix('cms:');
    await revalidateStorefront({ tags: ['cms'], paths: ['/', '/journal', `/journal/${slug}`] });
    await logAudit(req, 'JOURNAL_UPDATED', 'JOURNAL', slug, { title: updated.title });
    res.json({ article: updated });
  })
);

adminRouter.delete(
  '/journal/:slug',
  requirePermission('cms:write'),
  asyncHandler(async (req, res) => {
    assertNotDemoDestructive(req, 'Demo Admin cannot delete journal articles');
    const slug = String(req.params.slug || '').toLowerCase();
    const cms = await CmsContentModel.findOne({ key: 'global' });
    if (!cms) throw new AppError(404, 'CMS_NOT_FOUND', 'CMS record missing');
    const beforeLen = cms.journalArticles.length;
    cms.journalArticles = cms.journalArticles.filter((a) => a.slug !== slug);
    if (cms.journalArticles.length === beforeLen) {
      throw new AppError(404, 'ARTICLE_NOT_FOUND', 'Journal article not found');
    }
    await cms.save();
    await cache.delPrefix('cms:');
    await revalidateStorefront({ tags: ['cms'], paths: ['/', '/journal'] });
    await logAudit(req, 'JOURNAL_DELETED', 'JOURNAL', slug);
    res.json({ ok: true });
  })
);

// --- Discounts & CMS & Emails & Settings & Staff & Audit & Demo Reset ---

adminRouter.get(
  '/discounts',
  requirePermission('dashboard:read'),
  asyncHandler(async (_req, res) => {
    const discounts = await DiscountModel.find({}).sort({ createdAt: -1 }).lean();
    res.json({ discounts: discounts.map((d) => ({ ...d, id: String(d._id) })) });
  })
);

adminRouter.post(
  '/discounts',
  requirePermission('discounts:write'),
  validateBody(discountCreateSchema),
  asyncHandler(async (req, res) => {
    const discount = await DiscountModel.create({
      ...req.body,
      expiresAt: new Date(req.body.expiresAt),
    });
    await logAudit(
      req,
      'DISCOUNT_CREATED',
      'DISCOUNT',
      discount.code,
      { type: discount.type, value: discount.value },
      null,
      { code: discount.code, active: discount.active }
    );
    res.status(201).json({ discount: { ...discount.toObject(), id: String(discount._id) } });
  })
);

adminRouter.patch(
  '/discounts/:id',
  requirePermission('discounts:write'),
  asyncHandler(async (req, res) => {
    const active = Boolean(req.body.active);
    const before = await DiscountModel.findById(req.params.id).lean();
    if (!before) throw new AppError(404, 'DISCOUNT_NOT_FOUND', 'Discount not found');
    const discount = await DiscountModel.findByIdAndUpdate(
      req.params.id,
      { $set: { active } },
      { new: true }
    );
    if (!discount) throw new AppError(404, 'DISCOUNT_NOT_FOUND', 'Discount not found');
    await logAudit(
      req,
      'DISCOUNT_TOGGLED',
      'DISCOUNT',
      discount.code,
      { active },
      { active: before.active },
      { active }
    );
    res.json({ discount: { ...discount.toObject(), id: String(discount._id) } });
  })
);

adminRouter.get(
  '/cms',
  requirePermission('dashboard:read'),
  asyncHandler(async (_req, res) => {
    const cms = await CmsContentModel.findOne({ key: 'global' }).lean();
    res.json({ cms });
  })
);

adminRouter.put(
  '/cms',
  requirePermission('cms:write'),
  validateBody(cmsUpdateSchema),
  asyncHandler(async (req, res) => {
    const before = await CmsContentModel.findOne({ key: 'global' }).lean();
    const cms = await CmsContentModel.findOneAndUpdate(
      { key: 'global' },
      { $set: req.body },
      { new: true }
    );
    await cache.delPrefix('cms:');
    await revalidateStorefront({ tags: ['cms'], paths: ['/', '/shop', '/drops'] });
    await logAudit(
      req,
      'CMS_UPDATED',
      'CMS',
      'global',
      { fields: Object.keys(req.body) },
      before
        ? {
            announcementText: before.announcementText,
            heroHeadline: before.heroHeadline,
          }
        : null,
      {
        announcementText: req.body.announcementText,
        heroHeadline: req.body.heroHeadline,
      }
    );
    res.json({ cms });
  })
);

adminRouter.get(
  '/emails',
  requirePermission('dashboard:read'),
  asyncHandler(async (_req, res) => {
    res.json({
      previews: getEmailPreviews(),
      templates: getDefaultTemplateShowcase(),
    });
  })
);

adminRouter.get(
  '/settings',
  requirePermission('dashboard:read'),
  asyncHandler(async (_req, res) => {
    const existing = await StoreSettingsModel.findOne({ key: 'global' }).lean();
    const settings = existing ?? (await StoreSettingsModel.create({ key: 'global' })).toObject();
    res.json({ settings });
  })
);

adminRouter.put(
  '/settings',
  requirePermission('settings:write'),
  validateBody(storeSettingsSchema),
  asyncHandler(async (req, res) => {
    const before = await StoreSettingsModel.findOne({ key: 'global' }).lean();
    const settings = await StoreSettingsModel.findOneAndUpdate(
      { key: 'global' },
      { $set: req.body },
      { new: true, upsert: true }
    );
    await logAudit(
      req,
      'SETTINGS_UPDATED',
      'SETTINGS',
      'global',
      { storeName: req.body.storeName },
      before
        ? {
            freeShippingThresholdPaisa: before.freeShippingThresholdPaisa,
            defaultLowStockThreshold: before.defaultLowStockThreshold,
          }
        : null,
      {
        freeShippingThresholdPaisa: req.body.freeShippingThresholdPaisa,
        defaultLowStockThreshold: req.body.defaultLowStockThreshold,
      }
    );
    res.json({ settings });
  })
);

adminRouter.get(
  '/staff',
  requirePermission('staff:manage'),
  asyncHandler(async (_req, res) => {
    const staff = await UserModel.find({ role: { $ne: 'CUSTOMER' } })
      .select('name email role isActive phone createdAt updatedAt')
      .sort({ createdAt: 1 })
      .lean();
    res.json({
      staff: staff.map((s) => ({
        ...s,
        isActive: s.isActive !== false,
        id: String(s._id),
      })),
    });
  })
);

adminRouter.patch(
  '/staff/:id',
  requirePermission('staff:manage'),
  validateBody(staffUpdateSchema),
  asyncHandler(async (req, res) => {
    const id = String(req.params.id || '');
    if (!mongoose.Types.ObjectId.isValid(id)) {
      throw new AppError(400, 'INVALID_ID', 'Invalid staff ID');
    }
    const target = await UserModel.findById(id);
    if (!target || target.role === 'CUSTOMER') {
      throw new AppError(404, 'STAFF_NOT_FOUND', 'Staff member not found');
    }
    if (String(target._id) === req.user!.sub) {
      if (req.body.isActive === false) {
        throw new AppError(400, 'SELF_DEACTIVATION_BLOCKED', 'You cannot deactivate your own active account');
      }
      if (req.body.role && req.body.role !== target.role) {
        throw new AppError(400, 'SELF_ROLE_CHANGE_BLOCKED', 'You cannot change your own role');
      }
    }

    const before = { role: target.role, isActive: target.isActive !== false };
    if (req.body.role) target.role = req.body.role;
    if (req.body.isActive !== undefined) {
      target.isActive = req.body.isActive;
      if (req.body.isActive === false) {
        target.refreshTokenHashes = [];
      }
    }
    await target.save();

    await logAudit(
      req,
      'STAFF_UPDATED',
      'USER',
      target.email,
      req.body,
      before,
      { role: target.role, isActive: target.isActive }
    );

    res.json({
      member: {
        id: String(target._id),
        name: target.name,
        email: target.email,
        role: target.role,
        isActive: target.isActive,
      },
    });
  })
);

adminRouter.get(
  '/audit-logs',
  requirePermission('audit:read'),
  asyncHandler(async (req, res) => {
    const actor = String(req.query.actor || '').trim();
    const action = String(req.query.action || '').trim();
    const resourceType = String(req.query.resourceType || '').trim();
    const from = req.query.from ? new Date(String(req.query.from)) : null;
    const to = req.query.to ? new Date(String(req.query.to)) : null;
    const page = Math.max(1, Number(req.query.page || 1));
    const limit = Math.min(100, Math.max(1, Number(req.query.limit || 40)));

    const filter: Record<string, unknown> = {};
    if (actor) filter.actorEmail = new RegExp(escapeRegex(actor), 'i');
    if (action) filter.action = new RegExp(escapeRegex(action), 'i');
    if (resourceType) filter.resourceType = resourceType.toUpperCase();
    if ((from && !Number.isNaN(from.getTime())) || (to && !Number.isNaN(to.getTime()))) {
      const range: Record<string, Date> = {};
      if (from && !Number.isNaN(from.getTime())) range.$gte = from;
      if (to && !Number.isNaN(to.getTime())) {
        const end = new Date(to);
        end.setHours(23, 59, 59, 999);
        range.$lte = end;
      }
      filter.createdAt = range;
    }

    const skip = (page - 1) * limit;
    const [logs, total] = await Promise.all([
      AuditLogModel.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
      AuditLogModel.countDocuments(filter),
    ]);

    res.json({
      logs: logs.map((l) => ({ ...l, id: String(l._id) })),
      pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
    });
  })
);

adminRouter.post(
  '/demo/reset',
  requirePermission('demo:reset'),
  rateLimit({ keyPrefix: 'demo_reset', windowSeconds: 60, maxRequests: 3 }),
  asyncHandler(async (req, res) => {
    const summary = await seedDatabase({ reset: true });
    await revalidateStorefront({
      tags: ['products', 'collections', 'cms'],
      paths: ['/', '/shop', '/drops', '/journal'],
    });
    await logAudit(req, 'DEMO_RESET', 'SYSTEM', 'global', summary);
    res.json({ ok: true, summary });
  })
);

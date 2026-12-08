import { Router } from 'express';
import {
  productQuerySchema,
  reviewCreateSchema,
  type ProductQueryInput,
} from '@trak/shared';
import { cache } from '../../config/cache.js';
import { requireCustomerAuth } from '../../middleware/auth.js';
import { AppError, asyncHandler } from '../../middleware/errorHandler.js';
import { rateLimit } from '../../middleware/security.js';
import { validateBody, validateQuery } from '../../middleware/validate.js';
import {
  CmsContentModel,
  CollectionModel,
  OrderModel,
  ProductModel,
  ReviewModel,
  UserModel,
  VariantModel,
} from '../../models/index.js';

export const catalogRouter = Router();

function escapeRegex(input: string): string {
  return input.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

catalogRouter.get(
  '/products',
  validateQuery(productQuerySchema),
  asyncHandler(async (req, res) => {
    const query = res.locals.validatedQuery as ProductQueryInput;
    const cacheKey = `catalog:products:${JSON.stringify(query)}`;
    res.setHeader('Cache-Control', 'public, max-age=20, stale-while-revalidate=60');
    const cached = await cache.getJson<Record<string, unknown>>(cacheKey);
    if (cached) {
      res.json(cached);
      return;
    }

    const filter: Record<string, unknown> = { status: 'PUBLISHED' };
    if (query.category) filter.category = query.category;
    if (query.collection) filter.collectionSlug = query.collection;
    if (query.minPricePaisa != null || query.maxPricePaisa != null) {
      const priceFilter: Record<string, number> = {};
      if (query.minPricePaisa != null) priceFilter.$gte = query.minPricePaisa;
      if (query.maxPricePaisa != null) priceFilter.$lte = query.maxPricePaisa;
      filter.pricePaisa = priceFilter;
    }

    if (query.q) {
      const regex = new RegExp(escapeRegex(query.q), 'i');
      filter.$or = [
        { title: regex },
        { subtitle: regex },
        { tags: regex },
        { collectionSlug: regex },
      ];
    }

    // Variant-level filters (color, size, inStockOnly)
    if (query.color || query.size != null || query.inStockOnly) {
      const vFilter: Record<string, unknown> = {};
      if (query.color) vFilter.colorName = new RegExp(escapeRegex(query.color), 'i');
      if (query.size != null) vFilter.sizeEu = query.size;
      if (query.inStockOnly) vFilter.stock = { $gt: 0 };
      const matchingProductIds = await VariantModel.distinct('productId', vFilter);
      filter._id = { $in: matchingProductIds };
    }

    const sortSpec: Record<string, 1 | -1> =
      query.sort === 'price-asc'
        ? { pricePaisa: 1 }
        : query.sort === 'price-desc'
          ? { pricePaisa: -1 }
          : query.sort === 'newest'
            ? { createdAt: -1 }
            : query.sort === 'rating'
              ? { ratingAverage: -1 }
              : { isFeatured: -1, createdAt: -1 };

    const skip = (query.page - 1) * query.limit;
    const [items, total, allVariants] = await Promise.all([
      ProductModel.find(filter).sort(sortSpec).skip(skip).limit(query.limit).lean(),
      ProductModel.countDocuments(filter),
      VariantModel.find({}).select('productId sku colorName colorHex sizeEu stock lowStockThreshold').lean(),
    ]);

    const variantsByProduct = new Map<string, typeof allVariants>();
    for (const v of allVariants) {
      const pid = String(v.productId);
      const list = variantsByProduct.get(pid) || [];
      list.push(v);
      variantsByProduct.set(pid, list);
    }

    const enriched = items.map((p) => {
      const variants = variantsByProduct.get(String(p._id)) || [];
      const totalStock = variants.reduce((s, v) => s + v.stock, 0);
      const hasLowStock = variants.some((v) => v.stock > 0 && v.stock <= v.lowStockThreshold);
      return {
        ...p,
        id: String(p._id),
        variants: variants.map((v) => ({ ...v, id: String(v._id) })),
        totalStock,
        hasLowStock,
      };
    });

    const payload = {
      items: enriched,
      pagination: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / query.limit)),
      },
    };
    await cache.setJson(cacheKey, payload, 20);
    res.json(payload);
  })
);

catalogRouter.get(
  '/products/suggestions',
  rateLimit({ keyPrefix: 'search', windowSeconds: 60, maxRequests: 60 }),
  asyncHandler(async (req, res) => {
    const q = String(req.query.q || '').trim();
    if (!q || q.length < 2) {
      res.json({ suggestions: [] });
      return;
    }
    const regex = new RegExp(escapeRegex(q), 'i');
    const items = await ProductModel.find({
      status: 'PUBLISHED',
      $or: [{ title: regex }, { subtitle: regex }, { tags: regex }],
    })
      .select('title slug subtitle pricePaisa images category')
      .limit(6)
      .lean();
    res.json({
      suggestions: items.map((p) => ({
        id: String(p._id),
        title: p.title,
        slug: p.slug,
        subtitle: p.subtitle,
        pricePaisa: p.pricePaisa,
        image: p.images[0],
        category: p.category,
      })),
    });
  })
);

catalogRouter.get(
  '/products/:slug',
  asyncHandler(async (req, res) => {
    const slug = String(req.params.slug || '').toLowerCase();
    const product = await ProductModel.findOne({ slug, status: 'PUBLISHED' }).lean();
    if (!product) {
      throw new AppError(404, 'PRODUCT_NOT_FOUND', 'Product not found');
    }

    const [variants, reviews, related] = await Promise.all([
      VariantModel.find({ productId: product._id }).sort({ colorName: 1, sizeEu: 1 }).lean(),
      ReviewModel.find({ productId: product._id }).sort({ createdAt: -1 }).lean(),
      ProductModel.find({
        _id: { $ne: product._id },
        status: 'PUBLISHED',
        $or: [{ collectionSlug: product.collectionSlug }, { category: product.category }],
      })
        .limit(4)
        .select('title slug subtitle pricePaisa compareAtPricePaisa images isNewArrival category collectionSlug')
        .lean(),
    ]);

    res.setHeader('Cache-Control', 'public, max-age=20, stale-while-revalidate=60');
    res.json({
      product: {
        ...product,
        id: String(product._id),
        variants: variants.map((v) => ({ ...v, id: String(v._id) })),
      },
      reviews: reviews.map((r) => ({ ...r, id: String(r._id) })),
      related: related.map((r) => ({ ...r, id: String(r._id) })),
    });
  })
);

catalogRouter.post(
  '/products/:slug/reviews',
  requireCustomerAuth,
  validateBody(reviewCreateSchema),
  asyncHandler(async (req, res) => {
    const product = await ProductModel.findOne({
      slug: String(req.params.slug || '').toLowerCase(),
      status: 'PUBLISHED',
    });
    if (!product) throw new AppError(404, 'PRODUCT_NOT_FOUND', 'Product not found');

    const user = await UserModel.findById(req.user!.sub).lean();
    const purchased = await OrderModel.exists({
      userId: req.user!.sub,
      'items.productId': product._id,
    });

    const review = await ReviewModel.create({
      productId: product._id,
      userId: req.user!.sub,
      authorName: user?.name || req.user!.email,
      rating: req.body.rating,
      title: req.body.title,
      comment: req.body.comment,
      verifiedPurchase: Boolean(purchased),
    });

    const stats = await ReviewModel.aggregate([
      { $match: { productId: product._id } },
      { $group: { _id: null, avg: { $avg: '$rating' }, count: { $sum: 1 } } },
    ]);
    if (stats[0]) {
      product.ratingAverage = Number(stats[0].avg.toFixed(2));
      product.reviewCount = stats[0].count;
      await product.save();
    }

    await cache.delPrefix('catalog:');
    res.status(201).json({ review: { ...review.toObject(), id: String(review._id) } });
  })
);

catalogRouter.get(
  '/collections',
  asyncHandler(async (_req, res) => {
    res.setHeader('Cache-Control', 'public, max-age=20, stale-while-revalidate=60');
    const cacheKey = 'catalog:collections';
    const cached = await cache.getJson<Record<string, unknown>>(cacheKey);
    if (cached) {
      res.json(cached);
      return;
    }

    const collections = await CollectionModel.find({}).sort({ sortOrder: 1 }).lean();
    const payload = {
      collections: collections.map((c) => ({ ...c, id: String(c._id) })),
    };
    await cache.setJson(cacheKey, payload, 60);
    res.json(payload);
  })
);

catalogRouter.get(
  '/collections/:slug',
  asyncHandler(async (req, res) => {
    res.setHeader('Cache-Control', 'public, max-age=20, stale-while-revalidate=60');
    const collection = await CollectionModel.findOne({
      slug: String(req.params.slug || '').toLowerCase(),
    }).lean();
    if (!collection) throw new AppError(404, 'COLLECTION_NOT_FOUND', 'Collection not found');

    const products = await ProductModel.find({
      collectionSlug: collection.slug,
      status: 'PUBLISHED',
    }).lean();

    res.json({
      collection: { ...collection, id: String(collection._id) },
      products: products.map((p) => ({ ...p, id: String(p._id) })),
    });
  })
);

catalogRouter.get(
  '/categories',
  asyncHandler(async (_req, res) => {
    res.setHeader('Cache-Control', 'public, max-age=20, stale-while-revalidate=60');
    const cacheKey = 'catalog:categories';
    const cached = await cache.getJson<Record<string, unknown>>(cacheKey);
    if (cached) {
      res.json(cached);
      return;
    }
    const grouped = await ProductModel.aggregate<{ _id: string; count: number }>([
      { $match: { status: 'PUBLISHED' } },
      { $group: { _id: '$category', count: { $sum: 1 } } },
      { $sort: { count: -1, _id: 1 } },
    ]);
    const payload = {
      categories: grouped.map((g) => ({
        slug: g._id,
        productCount: g.count,
      })),
    };
    await cache.setJson(cacheKey, payload, 60);
    res.json(payload);
  })
);

catalogRouter.get(
  '/drops',
  asyncHandler(async (_req, res) => {
    res.setHeader('Cache-Control', 'public, max-age=20, stale-while-revalidate=60');
    const cacheKey = 'catalog:drops';
    const cached = await cache.getJson<Record<string, unknown>>(cacheKey);
    if (cached) {
      res.json(cached);
      return;
    }
    const [dropCollections, dropProducts] = await Promise.all([
      CollectionModel.find({ isDrop: true }).sort({ sortOrder: 1 }).lean(),
      ProductModel.find({
        status: 'PUBLISHED',
        $or: [{ category: 'limited-drops' }, { dropEndsAt: { $ne: null } }],
      })
        .select('title slug subtitle pricePaisa compareAtPricePaisa images category collectionSlug dropEndsAt')
        .lean(),
    ]);
    const payload = {
      drops: dropCollections.map((c) => ({
        ...c,
        id: String(c._id),
        products: dropProducts
          .filter((p) => p.collectionSlug === c.slug || p.category === 'limited-drops')
          .map((p) => ({ ...p, id: String(p._id) })),
      })),
    };
    await cache.setJson(cacheKey, payload, 20);
    res.json(payload);
  })
);

catalogRouter.get(
  '/cms',
  asyncHandler(async (_req, res) => {
    res.setHeader('Cache-Control', 'public, max-age=20, stale-while-revalidate=60');
    const cacheKey = 'cms:global';
    const cached = await cache.getJson<Record<string, unknown>>(cacheKey);
    if (cached) {
      res.json(cached);
      return;
    }
    const cms = await CmsContentModel.findOne({ key: 'global' }).lean();
    if (!cms) throw new AppError(404, 'CMS_NOT_FOUND', 'CMS content unavailable');
    const payload = { cms };
    await cache.setJson(cacheKey, payload, 60);
    res.json(payload);
  })
);

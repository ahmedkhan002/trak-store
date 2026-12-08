import { Router } from 'express';
import mongoose from 'mongoose';
import {
  applyCouponSchema,
  calculateOrderTotals,
  checkoutSchema,
  contactSchema,
  mergeCartSchema,
  newsletterSchema,
  notifyDropSchema,
  paymentWebhookSchema,
} from '@trak/shared';
import { optionalCustomerAuth, requireCustomerAuth } from '../../middleware/auth.js';
import { AppError, asyncHandler } from '../../middleware/errorHandler.js';
import { rateLimit } from '../../middleware/security.js';
import { persistUploadedImage, uploadMiddleware } from '../../middleware/upload.js';
import { validateBody } from '../../middleware/validate.js';
import {
  CartModel,
  ContactMessageModel,
  DiscountModel,
  DropNotificationModel,
  NewsletterModel,
  OrderModel,
  ProductModel,
  ShipmentModel,
  StoreSettingsModel,
  VariantModel,
  WishlistModel,
} from '../../models/index.js';
import { getCourierQuote, shippingProvider } from '../../services/courierService.js';
import { placeOrderAtomic } from '../../services/orderService.js';
import { processPaymentWebhook } from '../../services/paymentService.js';

export const commerceRouter = Router();

async function hydrateCartItems(
  items: Array<{ productId: unknown; variantSku: string; quantity: number }>
) {
  if (items.length === 0) return [];
  const skus = items.map((i) => i.variantSku.toUpperCase());
  const variants = await VariantModel.find({ sku: { $in: skus } }).lean();
  const productIds = Array.from(new Set(variants.map((v) => String(v.productId))));
  const products = await ProductModel.find({ _id: { $in: productIds } }).lean();

  const variantBySku = new Map(variants.map((v) => [v.sku, v]));
  const productById = new Map(products.map((p) => [String(p._id), p]));

  return items
    .map((item) => {
      const variant = variantBySku.get(item.variantSku.toUpperCase());
      if (!variant) return null;
      const product = productById.get(String(variant.productId));
      if (!product || product.status !== 'PUBLISHED') return null;
      return {
        productId: String(product._id),
        slug: product.slug,
        title: product.title,
        image: product.images[0] || '/images/editorial/hero-kinetic-asphalt.jpg',
        variantSku: variant.sku,
        colorName: variant.colorName,
        sizeEu: variant.sizeEu,
        unitPricePaisa: product.pricePaisa,
        quantity: Math.min(item.quantity, Math.max(1, variant.stock)),
        availableStock: variant.stock,
      };
    })
    .filter(Boolean);
}

// --- Cart & Merge ---

commerceRouter.get(
  '/cart',
  optionalCustomerAuth,
  asyncHandler(async (req, res) => {
    const guestId = (req.headers['x-guest-session'] as string) || '';
    const filter = req.user
      ? { userId: new mongoose.Types.ObjectId(req.user.sub) }
      : guestId
        ? { guestSessionId: guestId }
        : null;
    if (!filter) {
      res.json({ items: [] });
      return;
    }
    const cart = await CartModel.findOne(filter).lean();
    const hydrated = await hydrateCartItems(cart?.items || []);
    res.json({ items: hydrated });
  })
);

commerceRouter.put(
  '/cart',
  optionalCustomerAuth,
  validateBody(mergeCartSchema),
  asyncHandler(async (req, res) => {
    const guestId = (req.headers['x-guest-session'] as string) || '';
    const items = (req.body.items as Array<{ productId: string; variantSku: string; quantity: number }>).map(
      (i) => ({
        productId: new mongoose.Types.ObjectId(i.productId),
        variantSku: i.variantSku.toUpperCase(),
        quantity: i.quantity,
      })
    );

    if (req.user) {
      await CartModel.findOneAndUpdate(
        { userId: new mongoose.Types.ObjectId(req.user.sub) },
        { $set: { items }, $unset: { guestSessionId: '' } },
        { upsert: true }
      );
    } else if (guestId) {
      await CartModel.findOneAndUpdate(
        { guestSessionId: guestId },
        { $set: { items }, $unset: { userId: '' } },
        { upsert: true }
      );
    }
    const hydrated = await hydrateCartItems(items);
    res.json({ items: hydrated });
  })
);

commerceRouter.post(
  '/cart/merge',
  requireCustomerAuth,
  validateBody(mergeCartSchema),
  asyncHandler(async (req, res) => {
    const userId = new mongoose.Types.ObjectId(req.user!.sub);
    const existing = await CartModel.findOne({ userId });
    const mergedMap = new Map<string, { productId: mongoose.Types.ObjectId; variantSku: string; quantity: number }>();

    for (const item of existing?.items || []) {
      mergedMap.set(item.variantSku, {
        productId: item.productId,
        variantSku: item.variantSku,
        quantity: item.quantity,
      });
    }
    for (const item of req.body.items as Array<{ productId: string; variantSku: string; quantity: number }>) {
      const sku = item.variantSku.toUpperCase();
      const prev = mergedMap.get(sku);
      if (prev) {
        prev.quantity = Math.min(10, prev.quantity + item.quantity);
      } else {
        mergedMap.set(sku, {
          productId: new mongoose.Types.ObjectId(item.productId),
          variantSku: sku,
          quantity: item.quantity,
        });
      }
    }

    const mergedItems = Array.from(mergedMap.values());
    await CartModel.findOneAndUpdate(
      { userId },
      { $set: { items: mergedItems } },
      { upsert: true }
    );
    const hydrated = await hydrateCartItems(mergedItems);
    res.json({ items: hydrated });
  })
);

// --- Coupon Validation & Shipping Quote ---

commerceRouter.post(
  '/coupons/validate',
  rateLimit({
    keyPrefix: 'coupon',
    windowSeconds: 60,
    maxRequests: 25,
    message: 'Too many coupon checks. Please wait briefly.',
  }),
  validateBody(applyCouponSchema),
  asyncHandler(async (req, res) => {
    const { code, subtotalPaisa = 0, city = 'Karachi' } = req.body;
    const discount = await DiscountModel.findOne({ code: code.toUpperCase() }).lean();
    if (!discount || !discount.active) {
      throw new AppError(400, 'COUPON_INVALID', `Coupon ${code} does not exist`);
    }
    if (discount.expiresAt.getTime() <= Date.now()) {
      throw new AppError(400, 'COUPON_EXPIRED', `Coupon ${code} has expired`);
    }
    if (discount.usageLimit != null && discount.usedCount >= discount.usageLimit) {
      throw new AppError(400, 'COUPON_EXHAUSTED', `Coupon ${code} usage limit reached`);
    }
    if (subtotalPaisa > 0 && subtotalPaisa < discount.minOrderPaisa) {
      throw new AppError(
        400,
        'COUPON_MIN_NOT_MET',
        `Requires minimum order of PKR ${Math.round(discount.minOrderPaisa / 100)}`
      );
    }

    const settings = await StoreSettingsModel.findOne({ key: 'global' }).lean();
    const dynamicCity = settings?.cityRates?.find(
      (c) => c.city.toLowerCase() === city.trim().toLowerCase()
    );

    const totals = calculateOrderTotals({
      items: subtotalPaisa > 0 ? [{ unitPricePaisa: subtotalPaisa, quantity: 1 }] : [],
      city,
      discount: {
        code: discount.code,
        type: discount.type,
        value: discount.value,
        minOrderPaisa: discount.minOrderPaisa,
        maxDiscountPaisa: discount.maxDiscountPaisa,
      },
      freeShippingThresholdPaisa: settings?.freeShippingThresholdPaisa,
      shippingRateOverridePaisa: dynamicCity?.ratePaisa,
    });

    res.json({
      coupon: {
        code: discount.code,
        description: discount.description,
        type: discount.type,
        value: discount.value,
        minOrderPaisa: discount.minOrderPaisa,
        maxDiscountPaisa: discount.maxDiscountPaisa,
      },
      preview: totals,
    });
  })
);

commerceRouter.get(
  '/shipping/quote',
  asyncHandler(async (req, res) => {
    const city = String(req.query.city || 'Karachi');
    const subtotalPaisa = Math.max(0, Number(req.query.subtotalPaisa || 0));
    const settings = await StoreSettingsModel.findOne({ key: 'global' }).lean();
    const dynamicCity = settings?.cityRates?.find(
      (c) => c.city.toLowerCase() === city.trim().toLowerCase()
    );
    const courier = dynamicCity || getCourierQuote(city);
    const totals = calculateOrderTotals({
      items: subtotalPaisa > 0 ? [{ unitPricePaisa: subtotalPaisa, quantity: 1 }] : [],
      city,
      freeShippingThresholdPaisa: settings?.freeShippingThresholdPaisa,
      shippingRateOverridePaisa: dynamicCity?.ratePaisa,
    });
    res.json({ courier, totals });
  })
);

// --- Checkout & Payment Webhook ---

commerceRouter.post(
  '/checkout',
  optionalCustomerAuth,
  rateLimit({
    keyPrefix: 'checkout',
    windowSeconds: 60,
    maxRequests: 20,
    message: 'Too many checkout attempts. Please wait a moment.',
  }),
  validateBody(checkoutSchema),
  asyncHandler(async (req, res) => {
    const result = await placeOrderAtomic(req.body, req.user?.sub || null);
    res.status(result.replayed ? 200 : 201).json(result);
  })
);

commerceRouter.post(
  '/payments/webhook',
  validateBody(paymentWebhookSchema),
  asyncHandler(async (req, res) => {
    const result = await processPaymentWebhook(req.body);
    res.json(result);
  })
);

// --- Orders & Tracking (Object-level Auth Enforced) ---

commerceRouter.get(
  '/orders',
  requireCustomerAuth,
  asyncHandler(async (req, res) => {
    const orders = await OrderModel.find({ userId: req.user!.sub })
      .sort({ createdAt: -1 })
      .lean();
    res.json({
      orders: orders.map((o) => ({ ...o, id: String(o._id) })),
    });
  })
);

commerceRouter.get(
  '/orders/confirm/:orderNumber',
  optionalCustomerAuth,
  asyncHandler(async (req, res) => {
    const orderNumber = String(req.params.orderNumber || '').toUpperCase();
    const order = await OrderModel.findOne({ orderNumber }).lean();
    if (!order) throw new AppError(404, 'ORDER_NOT_FOUND', 'Order not found');

    const emailQuery = String(req.query.email || '').trim().toLowerCase();
    const isOwner = req.user && order.userId && String(order.userId) === req.user.sub;
    const emailMatches = emailQuery && emailQuery === order.guestEmail.toLowerCase();

    if (!isOwner && !emailMatches) {
      throw new AppError(
        403,
        'ORDER_ACCESS_DENIED',
        'Provide the matching order email or sign in to view full order confirmation'
      );
    }

    const shipment = await ShipmentModel.findOne({ orderId: order._id }).lean();
    res.json({
      order: { ...order, id: String(order._id) },
      shipment,
    });
  })
);

commerceRouter.get(
  '/orders/track/:orderNumber',
  asyncHandler(async (req, res) => {
    const key = String(req.params.orderNumber || '').trim().toUpperCase();
    const order = await OrderModel.findOne({
      $or: [{ orderNumber: key }, { trackingNumber: key }],
    })
      .select(
        'orderNumber guestEmail paymentMethod paymentStatus fulfillmentStatus trackingNumber shippingAddress.city shippingAddress.province shippingAddress.phone items subtotalPaisa discountPaisa shippingPaisa totalPaisa createdAt'
      )
      .lean();
    if (!order) throw new AppError(404, 'ORDER_NOT_FOUND', 'Order number not found');

    const emailQuery = String(req.query.email || '').trim().toLowerCase();
    const phoneQuery = String(req.query.phone || '').replace(/[\s-]/g, '').trim();
    if (emailQuery && emailQuery !== order.guestEmail.toLowerCase()) {
      throw new AppError(403, 'ORDER_ACCESS_DENIED', 'Email does not match this order');
    }
    if (phoneQuery) {
      const normalizedOrderPhone = String(order.shippingAddress.phone || '').replace(/[\s-]/g, '');
      const match =
        normalizedOrderPhone === phoneQuery ||
        normalizedOrderPhone.replace(/^\+92/, '0') === phoneQuery.replace(/^\+92/, '0');
      if (!match) {
        throw new AppError(403, 'ORDER_ACCESS_DENIED', 'Phone number does not match this order');
      }
    }

    const shipment = await ShipmentModel.findOne({ orderNumber: order.orderNumber }).lean();
    const timeline = shipment
      ? shippingProvider.advanceTimelineOverTime(
          shipment.timeline,
          order.fulfillmentStatus,
          order.shippingAddress.city,
          new Date(order.createdAt)
        )
      : [];

    res.json({
      tracking: {
        orderNumber: order.orderNumber,
        trackingNumber: order.trackingNumber,
        fulfillmentStatus: order.fulfillmentStatus,
        paymentStatus: order.paymentStatus,
        paymentMethod: order.paymentMethod,
        destination: `${order.shippingAddress.city}, ${order.shippingAddress.province}`,
        totalPaisa: order.totalPaisa,
        itemsCount: order.items.reduce((s, i) => s + i.quantity, 0),
        courierName: shipment?.courierName || 'TRAK Express Courier',
        etaDays: shipment?.etaDays || '2–3 business days',
        timeline,
        createdAt: order.createdAt,
      },
    });
  })
);

commerceRouter.get(
  '/orders/:orderNumber',
  requireCustomerAuth,
  asyncHandler(async (req, res) => {
    const orderNumber = String(req.params.orderNumber || '').toUpperCase();
    const order = await OrderModel.findOne({ orderNumber }).lean();
    if (!order) throw new AppError(404, 'ORDER_NOT_FOUND', 'Order not found');
    if (!order.userId || String(order.userId) !== req.user!.sub) {
      throw new AppError(403, 'ORDER_ACCESS_DENIED', 'You are not authorized to access this order');
    }
    const shipment = await ShipmentModel.findOne({ orderId: order._id }).lean();
    const timeline = shipment
      ? shippingProvider.advanceTimelineOverTime(
          shipment.timeline,
          order.fulfillmentStatus,
          order.shippingAddress.city,
          new Date(order.createdAt)
        )
      : [];
    res.json({
      order: { ...order, id: String(order._id) },
      shipment: shipment ? { ...shipment, timeline } : null,
    });
  })
);

// --- Wishlist ---

commerceRouter.get(
  '/wishlist',
  requireCustomerAuth,
  asyncHandler(async (req, res) => {
    const wishlist = await WishlistModel.findOne({ userId: req.user!.sub }).lean();
    if (!wishlist || wishlist.productIds.length === 0) {
      res.json({ products: [] });
      return;
    }
    const products = await ProductModel.find({
      _id: { $in: wishlist.productIds },
      status: 'PUBLISHED',
    })
      .select('title slug subtitle pricePaisa compareAtPricePaisa images category')
      .lean();
    res.json({ products: products.map((p) => ({ ...p, id: String(p._id) })) });
  })
);

commerceRouter.post(
  '/wishlist/toggle',
  requireCustomerAuth,
  asyncHandler(async (req, res) => {
    const productId = String(req.body.productId || '');
    if (!mongoose.Types.ObjectId.isValid(productId)) {
      throw new AppError(400, 'INVALID_PRODUCT_ID', 'Invalid product ID');
    }
    const oid = new mongoose.Types.ObjectId(productId);
    const existing = await WishlistModel.findOne({ userId: req.user!.sub });
    if (!existing) {
      await WishlistModel.create({ userId: req.user!.sub, productIds: [oid] });
      res.json({ wishlisted: true });
      return;
    }
    const hasIt = existing.productIds.some((id) => String(id) === productId);
    if (hasIt) {
      existing.productIds = existing.productIds.filter((id) => String(id) !== productId);
    } else {
      existing.productIds.push(oid);
    }
    await existing.save();
    res.json({ wishlisted: !hasIt });
  })
);

// --- Engagement & Proof Uploads ---

commerceRouter.post(
  '/newsletter',
  validateBody(newsletterSchema),
  asyncHandler(async (req, res) => {
    await NewsletterModel.findOneAndUpdate(
      { email: req.body.email },
      { $set: { source: req.body.source } },
      { upsert: true }
    );
    res.status(201).json({ ok: true, message: 'Subscribed to TRAK dispatches' });
  })
);

commerceRouter.post(
  '/drops/notify',
  validateBody(notifyDropSchema),
  asyncHandler(async (req, res) => {
    await DropNotificationModel.findOneAndUpdate(
      { email: req.body.email, productSlug: req.body.productSlug },
      { $setOnInsert: { email: req.body.email, productSlug: req.body.productSlug } },
      { upsert: true }
    );
    res.status(201).json({ ok: true, message: 'Added to drop restock alert list' });
  })
);

commerceRouter.post(
  '/contact',
  validateBody(contactSchema),
  asyncHandler(async (req, res) => {
    await ContactMessageModel.create(req.body);
    res.status(201).json({ ok: true, message: 'Message received by TRAK studio support' });
  })
);

commerceRouter.post(
  '/uploads',
  rateLimit({ keyPrefix: 'upload', windowSeconds: 60, maxRequests: 15 }),
  uploadMiddleware.single('file'),
  asyncHandler(async (req, res) => {
    if (!req.file) {
      throw new AppError(400, 'NO_FILE', 'Image file is required');
    }
    const result = await persistUploadedImage(req.file);
    res.status(201).json(result);
  })
);

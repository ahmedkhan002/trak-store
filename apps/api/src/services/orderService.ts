import crypto from 'node:crypto';
import mongoose from 'mongoose';
import {
  calculateOrderTotals,
  canTransitionFulfillment,
  type CheckoutInput,
  type FulfillmentStatus,
  type PaymentStatus,
} from '@trak/shared';
import { dbSupportsTransactions } from '../config/db.js';
import { AppError } from '../middleware/errorHandler.js';
import {
  CartModel,
  DiscountModel,
  OrderModel,
  PaymentModel,
  ProductModel,
  ShipmentModel,
  StockMovementModel,
  StoreSettingsModel,
  VariantModel,
  type OrderItemSnapshot,
} from '../models/index.js';
import {
  buildInitialShipmentTimeline,
  createMilestoneForStatus,
  generateTrackingNumber,
  getCourierQuote,
} from './courierService.js';
import { enqueueOrderEmail } from './emailService.js';
import { paymentProvider, signWebhookPayload } from './paymentService.js';

function generateOrderNumber(): string {
  const num = crypto.randomInt(1000, 9999);
  const rand = crypto.randomBytes(2).toString('hex').toUpperCase();
  return `TRK-2026-${num}${rand}`;
}

export async function placeOrderAtomic(
  input: CheckoutInput,
  userId?: string | null
) {
  // 1. Idempotency check: prevent double-submit or network retry duplicates
  const existingOrder = await OrderModel.findOne({ idempotencyKey: input.idempotencyKey }).lean();
  if (existingOrder) {
    const existingShipment = await ShipmentModel.findOne({ orderId: existingOrder._id }).lean();
    return {
      order: existingOrder,
      shipment: existingShipment,
      replayed: true,
    };
  }

  // 2. Deduplicate line items by SKU so concurrent/duplicate cart rows cannot bypass stock
  const mergedItems = new Map<string, { productId: string; variantSku: string; quantity: number }>();
  for (const item of input.items) {
    const sku = item.variantSku.toUpperCase();
    const prev = mergedItems.get(sku);
    if (prev) {
      prev.quantity = Math.min(10, prev.quantity + item.quantity);
    } else {
      mergedItems.set(sku, {
        productId: item.productId,
        variantSku: sku,
        quantity: item.quantity,
      });
    }
  }
  const requestedItems = Array.from(mergedItems.values());

  // 3. Validate coupon server-side (including mid-checkout expiry & usage limit)
  let discountInput: {
    id: mongoose.Types.ObjectId;
    code: string;
    type: 'PERCENTAGE' | 'FIXED' | 'FREE_SHIPPING';
    value: number;
    minOrderPaisa: number;
    maxDiscountPaisa?: number | null;
  } | null = null;

  if (input.couponCode && input.couponCode.trim().length > 0) {
    const code = input.couponCode.trim().toUpperCase();
    const discountDoc = await DiscountModel.findOne({ code });
    if (!discountDoc || !discountDoc.active) {
      throw new AppError(400, 'COUPON_INVALID', `Coupon ${code} is not valid`);
    }
    if (discountDoc.expiresAt.getTime() <= Date.now()) {
      throw new AppError(400, 'COUPON_EXPIRED', `Coupon ${code} has expired`);
    }
    if (discountDoc.usageLimit != null && discountDoc.usedCount >= discountDoc.usageLimit) {
      throw new AppError(400, 'COUPON_EXHAUSTED', `Coupon ${code} has reached its usage limit`);
    }
    discountInput = {
      id: discountDoc._id as mongoose.Types.ObjectId,
      code: discountDoc.code,
      type: discountDoc.type,
      value: discountDoc.value,
      minOrderPaisa: discountDoc.minOrderPaisa,
      maxDiscountPaisa: discountDoc.maxDiscountPaisa,
    };
  }

  const executeOrderCreation = async (session: mongoose.ClientSession | null) => {
    const decremented: Array<{
      variantId: mongoose.Types.ObjectId;
      productId: mongoose.Types.ObjectId;
      sku: string;
      qty: number;
      previousStock: number;
      newStock: number;
    }> = [];

    try {
      const snapshots: OrderItemSnapshot[] = [];

      for (const reqItem of requestedItems) {
        const product = await ProductModel.findById(reqItem.productId).session(session);
        if (!product || product.status !== 'PUBLISHED') {
          throw new AppError(400, 'PRODUCT_UNAVAILABLE', 'One or more products are no longer available');
        }

        // Atomic conditional decrement — two buyers on the last pair can NEVER both succeed
        const updatedVariant = await VariantModel.findOneAndUpdate(
          {
            productId: product._id,
            sku: reqItem.variantSku,
            stock: { $gte: reqItem.quantity },
          },
          { $inc: { stock: -reqItem.quantity } },
          { new: true, session }
        );

        if (!updatedVariant) {
          throw new AppError(
            409,
            'OUT_OF_STOCK',
            `Insufficient stock for ${product.title} (${reqItem.variantSku})`
          );
        }

        decremented.push({
          variantId: updatedVariant._id as mongoose.Types.ObjectId,
          productId: product._id as mongoose.Types.ObjectId,
          sku: updatedVariant.sku,
          qty: reqItem.quantity,
          previousStock: updatedVariant.stock + reqItem.quantity,
          newStock: updatedVariant.stock,
        });

        snapshots.push({
          productId: product._id as mongoose.Types.ObjectId,
          productSlug: product.slug,
          title: product.title,
          variantSku: updatedVariant.sku,
          colorName: updatedVariant.colorName,
          sizeEu: updatedVariant.sizeEu,
          image: product.images[0] || '/images/editorial/hero-kinetic-asphalt.jpg',
          unitPricePaisa: product.pricePaisa,
          quantity: reqItem.quantity,
          lineTotalPaisa: product.pricePaisa * reqItem.quantity,
        });
      }

      // Server-side recalculation — never trust client totals
      const storeSettings = await StoreSettingsModel.findOne({ key: 'global' }).lean();
      const dynamicCity = storeSettings?.cityRates?.find(
        (c) => c.city.toLowerCase() === input.shippingAddress.city.trim().toLowerCase()
      );
      const totals = calculateOrderTotals({
        items: snapshots.map((s) => ({
          unitPricePaisa: s.unitPricePaisa,
          quantity: s.quantity,
        })),
        city: input.shippingAddress.city,
        discount: discountInput,
        freeShippingThresholdPaisa: storeSettings?.freeShippingThresholdPaisa,
        shippingRateOverridePaisa: dynamicCity?.ratePaisa,
      });

      if (discountInput && totals.subtotalPaisa < discountInput.minOrderPaisa) {
        throw new AppError(
          400,
          'COUPON_MIN_NOT_MET',
          `Coupon ${discountInput.code} requires a minimum order of PKR ${Math.round(discountInput.minOrderPaisa / 100)}`
        );
      }

      if (discountInput) {
        const discountUpdated = await DiscountModel.findOneAndUpdate(
          {
            _id: discountInput.id,
            active: true,
            expiresAt: { $gt: new Date() },
            $or: [
              { usageLimit: null },
              { $expr: { $lt: ['$usedCount', '$usageLimit'] } },
            ],
          },
          { $inc: { usedCount: 1 } },
          { new: true, session }
        );
        if (!discountUpdated) {
          throw new AppError(400, 'COUPON_EXPIRED', 'Coupon expired or reached limit during checkout');
        }
      }

      const orderNumber = generateOrderNumber();
      const trackingNumber = generateTrackingNumber();
      const courier = getCourierQuote(input.shippingAddress.city);

      const authResult = paymentProvider.authorize({
        method: input.paymentMethod,
        amountPaisa: totals.totalPaisa,
        cardTestOutcome: input.cardTestOutcome,
      });

      const initialPaymentStatus: PaymentStatus = authResult.paymentStatus;
      const initialFulfillment: FulfillmentStatus = authResult.autoConfirmOrder
        ? 'CONFIRMED'
        : 'PENDING';
      const reservationExpiresAt = authResult.requiresReservationExpiry
        ? new Date(Date.now() + 30 * 60 * 1000)
        : null;

      const [order] = await OrderModel.create(
        [
          {
            orderNumber,
            userId: userId ? new mongoose.Types.ObjectId(userId) : null,
            guestEmail: input.email,
            shippingAddress: input.shippingAddress,
            items: snapshots,
            subtotalPaisa: totals.subtotalPaisa,
            discountPaisa: totals.discountPaisa,
            shippingPaisa: totals.shippingPaisa,
            totalPaisa: totals.totalPaisa,
            couponCode: discountInput ? discountInput.code : null,
            paymentMethod: input.paymentMethod,
            paymentStatus: initialPaymentStatus,
            fulfillmentStatus: initialFulfillment,
            idempotencyKey: input.idempotencyKey,
            trackingNumber,
            reservationExpiresAt,
            notes: input.notes || '',
          },
        ],
        { session }
      );

      if (!order) throw new AppError(500, 'ORDER_CREATE_FAILED', 'Failed to create order');
      const transactionRef = authResult.transactionRef;

      await PaymentModel.create(
        [
          {
            orderId: order._id,
            orderNumber,
            method: input.paymentMethod,
            status: initialPaymentStatus,
            amountPaisa: totals.totalPaisa,
            idempotencyKey: input.idempotencyKey,
            transactionRef,
            bankTransferRef: input.bankTransferRef || '',
            bankProofUrl: input.bankProofUrl || '',
            webhookEvents: [],
          },
        ],
        { session }
      );

      const [shipment] = await ShipmentModel.create(
        [
          {
            orderId: order._id,
            orderNumber,
            trackingNumber,
            courierName: courier.courierName,
            city: courier.city,
            etaDays: courier.etaDays,
            ratePaisa: totals.shippingPaisa,
            timeline: buildInitialShipmentTimeline(courier.city),
          },
        ],
        { session }
      );

      await StockMovementModel.insertMany(
        decremented.map((d) => ({
          variantId: d.variantId,
          productId: d.productId,
          sku: d.sku,
          delta: -d.qty,
          previousStock: d.previousStock,
          newStock: d.newStock,
          reason: 'ORDER',
          note: `Order ${orderNumber}`,
          actorEmail: input.email,
        })),
        { session: session ?? undefined }
      );
      if (!shipment) throw new AppError(500, 'SHIPMENT_CREATE_FAILED', 'Failed to create shipment');

      if (userId) {
        await CartModel.updateOne(
          { userId: new mongoose.Types.ObjectId(userId) },
          { $set: { items: [] } },
          { session: session ?? undefined }
        );
      }

      const sampleEventId = `evt_${crypto.randomBytes(6).toString('hex')}`;
      const sampleTs = Math.floor(Date.now() / 1000);
      const sampleWebhook = {
        eventId: sampleEventId,
        orderNumber,
        paymentStatus: 'PAID' as const,
        transactionRef,
        timestamp: sampleTs,
        signature: signWebhookPayload({
          eventId: sampleEventId,
          orderNumber,
          paymentStatus: 'PAID',
          transactionRef,
          timestamp: sampleTs,
        }),
      };

      enqueueOrderEmail(
        initialPaymentStatus === 'FAILED' ? 'PAYMENT_FAILED' : 'ORDER_CONFIRMATION',
        input.email,
        {
          customerName: input.shippingAddress.fullName,
          orderNumber,
          totalPaisa: totals.totalPaisa,
          trackingNumber,
          city: input.shippingAddress.city,
        }
      );

      return {
        order: order.toObject(),
        shipment: shipment.toObject(),
        sampleWebhook,
        replayed: false,
      };
    } catch (err) {
      // Compensation rollback if standalone MongoDB without replica set transactions
      if (!session && decremented.length > 0) {
        for (const d of decremented) {
          await VariantModel.updateOne({ _id: d.variantId }, { $inc: { stock: d.qty } });
        }
      }
      throw err;
    }
  };

  if (dbSupportsTransactions()) {
    const session = await mongoose.startSession();
    try {
      let result: Awaited<ReturnType<typeof executeOrderCreation>> | undefined;
      await session.withTransaction(async () => {
        result = await executeOrderCreation(session);
      });
      if (!result) throw new AppError(500, 'ORDER_TX_FAILED', 'Transaction returned empty');
      return result;
    } finally {
      await session.endSession();
    }
  }

  return executeOrderCreation(null);
}

export async function updateOrderByAdmin(
  orderId: string,
  updates: {
    fulfillmentStatus?: FulfillmentStatus;
    paymentStatus?: PaymentStatus;
    trackingNumber?: string;
    note?: string;
  },
  actorEmail: string
) {
  const order = await OrderModel.findById(orderId);
  if (!order) {
    throw new AppError(404, 'ORDER_NOT_FOUND', 'Order not found');
  }

  const prevFulfillment = order.fulfillmentStatus;

  if (
    updates.fulfillmentStatus &&
    !canTransitionFulfillment(prevFulfillment, updates.fulfillmentStatus)
  ) {
    throw new AppError(
      400,
      'INVALID_STATE_TRANSITION',
      `Cannot transition order from ${prevFulfillment} to ${updates.fulfillmentStatus}`
    );
  }

  if (updates.fulfillmentStatus) {
    order.fulfillmentStatus = updates.fulfillmentStatus;
  }
  if (updates.paymentStatus) {
    order.paymentStatus = updates.paymentStatus;
    await PaymentModel.updateOne(
      { orderId: order._id },
      { $set: { status: updates.paymentStatus } }
    );
  }
  if (updates.trackingNumber) {
    order.trackingNumber = updates.trackingNumber;
    await ShipmentModel.updateOne(
      { orderId: order._id },
      { $set: { trackingNumber: updates.trackingNumber } }
    );
  }
  if (updates.note !== undefined) {
    order.notes = updates.note;
  }

  await order.save();

  // Restore inventory when transitioning into CANCELLED
  if (updates.fulfillmentStatus === 'CANCELLED' && prevFulfillment !== 'CANCELLED') {
    for (const item of order.items) {
      const variant = await VariantModel.findOneAndUpdate(
        { sku: item.variantSku },
        { $inc: { stock: item.quantity } },
        { new: true }
      );
      if (variant) {
        await StockMovementModel.create({
          variantId: variant._id,
          productId: item.productId,
          sku: item.variantSku,
          delta: item.quantity,
          previousStock: variant.stock - item.quantity,
          newStock: variant.stock,
          reason: 'RETURN',
          note: `Order ${order.orderNumber} cancelled`,
          actorEmail,
        });
      }
    }
  }

  if (updates.fulfillmentStatus && updates.fulfillmentStatus !== prevFulfillment) {
    const milestone = createMilestoneForStatus(
      updates.fulfillmentStatus,
      order.shippingAddress.city
    );
    await ShipmentModel.updateOne(
      { orderId: order._id },
      { $push: { timeline: milestone } }
    );
    if (updates.fulfillmentStatus === 'SHIPPED') {
      enqueueOrderEmail('SHIPPING_DISPATCHED', order.guestEmail, {
        customerName: order.shippingAddress.fullName,
        orderNumber: order.orderNumber,
        totalPaisa: order.totalPaisa,
        trackingNumber: order.trackingNumber,
        city: order.shippingAddress.city,
      });
    }
  }

  return order.toObject();
}

export async function releaseExpiredReservations(now: Date = new Date()): Promise<number> {
  const expiredOrders = await OrderModel.find({
    fulfillmentStatus: 'PENDING',
    paymentStatus: { $in: ['PENDING', 'FAILED'] },
    reservationExpiresAt: { $ne: null, $lte: now },
  }).limit(50);

  let releasedCount = 0;
  for (const order of expiredOrders) {
    const locked = await OrderModel.findOneAndUpdate(
      { _id: order._id, fulfillmentStatus: 'PENDING' },
      {
        $set: {
          fulfillmentStatus: 'CANCELLED',
          paymentStatus: 'FAILED',
          reservationExpiresAt: null,
        },
      },
      { new: true }
    );
    if (!locked) continue;

    await PaymentModel.updateOne({ orderId: order._id }, { $set: { status: 'FAILED' } });

    for (const item of order.items) {
      const variant = await VariantModel.findOneAndUpdate(
        { sku: item.variantSku },
        { $inc: { stock: item.quantity } },
        { new: true }
      );
      if (variant) {
        await StockMovementModel.create({
          variantId: variant._id,
          productId: item.productId,
          sku: item.variantSku,
          delta: item.quantity,
          previousStock: variant.stock - item.quantity,
          newStock: variant.stock,
          reason: 'RESERVE_EXPIRED',
          note: `Unpaid reservation expired for order ${order.orderNumber}`,
          actorEmail: 'system@trak.demo',
        });
      }
    }
    releasedCount++;
  }
  return releasedCount;
}

export async function refundOrderByAdmin(
  orderId: string,
  input: { amountPaisa?: number; reason: string },
  actorEmail: string
) {
  const order = await OrderModel.findById(orderId);
  if (!order) {
    throw new AppError(404, 'ORDER_NOT_FOUND', 'Order not found');
  }
  if (order.paymentStatus !== 'PAID' && (order.refundedPaisa || 0) === 0) {
    throw new AppError(
      400,
      'REFUND_NOT_ELIGIBLE',
      'Only paid orders can be refunded'
    );
  }
  const alreadyRefunded = order.refundedPaisa || 0;
  const remaining = order.totalPaisa - alreadyRefunded;
  if (remaining <= 0) {
    throw new AppError(400, 'ALREADY_REFUNDED', 'Order has already been fully refunded');
  }
  const refundAmount = input.amountPaisa ?? remaining;
  if (refundAmount > remaining) {
    throw new AppError(
      400,
      'REFUND_EXCEEDS_TOTAL',
      `Refund amount exceeds remaining balance (${remaining} paisa)`
    );
  }

  const before = {
    paymentStatus: order.paymentStatus,
    refundedPaisa: alreadyRefunded,
    refundReason: order.refundReason || '',
  };

  const nextRefunded = alreadyRefunded + refundAmount;
  const fullyRefunded = nextRefunded >= order.totalPaisa;
  order.refundedPaisa = nextRefunded;
  order.refundReason = input.reason;
  if (fullyRefunded) {
    order.paymentStatus = 'REFUNDED';
  }
  const refundNote = `[Refund ${new Date().toISOString().slice(0, 10)} by ${actorEmail}]: PKR ${Math.round(refundAmount / 100)} — ${input.reason}`;
  order.notes = order.notes ? `${order.notes}\n${refundNote}` : refundNote;
  await order.save();

  await PaymentModel.updateOne(
    { orderId: order._id },
    { $set: { status: fullyRefunded ? 'REFUNDED' : order.paymentStatus } }
  );

  return {
    order: order.toObject(),
    refundAmountPaisa: refundAmount,
    fullyRefunded,
    before,
    after: {
      paymentStatus: order.paymentStatus,
      refundedPaisa: order.refundedPaisa,
      refundReason: order.refundReason,
    },
  };
}

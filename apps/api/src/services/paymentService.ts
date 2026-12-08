import crypto from 'node:crypto';
import type { PaymentMethod, PaymentStatus } from '@trak/shared';
import { env } from '../config/env.js';
import { AppError } from '../middleware/errorHandler.js';
import { OrderModel, PaymentModel } from '../models/index.js';
import { enqueueOrderEmail } from './emailService.js';

export interface PaymentIntentResult {
  paymentStatus: PaymentStatus;
  autoConfirmOrder: boolean;
  transactionRef: string;
  requiresReservationExpiry: boolean;
}

export interface PaymentProvider {
  readonly name: string;
  authorize(input: {
    method: PaymentMethod;
    amountPaisa: number;
    cardTestOutcome?: 'SUCCEED' | 'FAIL' | 'PENDING';
  }): PaymentIntentResult;
}

export class MockPaymentProvider implements PaymentProvider {
  readonly name = 'trak-mock-gateway';

  authorize(input: {
    method: PaymentMethod;
    amountPaisa: number;
    cardTestOutcome?: 'SUCCEED' | 'FAIL' | 'PENDING';
  }): PaymentIntentResult {
    const transactionRef = `TXN-${crypto.randomBytes(5).toString('hex').toUpperCase()}`;

    if (input.method === 'CARD_TEST') {
      if (input.cardTestOutcome === 'FAIL') {
        return {
          paymentStatus: 'FAILED',
          autoConfirmOrder: false,
          transactionRef,
          requiresReservationExpiry: true,
        };
      }
      if (input.cardTestOutcome === 'PENDING') {
        return {
          paymentStatus: 'PENDING',
          autoConfirmOrder: false,
          transactionRef,
          requiresReservationExpiry: true,
        };
      }
      return {
        paymentStatus: 'PAID',
        autoConfirmOrder: true,
        transactionRef,
        requiresReservationExpiry: false,
      };
    }

    if (input.method === 'BANK_TRANSFER') {
      return {
        paymentStatus: 'PENDING',
        autoConfirmOrder: false,
        transactionRef,
        requiresReservationExpiry: true,
      };
    }

    // COD stays PENDING payment until courier settlement, but reserves fulfillment without expiry
    return {
      paymentStatus: 'PENDING',
      autoConfirmOrder: false,
      transactionRef,
      requiresReservationExpiry: false,
    };
  }
}

export const paymentProvider: PaymentProvider = new MockPaymentProvider();

export function signWebhookPayload(payload: {
  eventId: string;
  orderNumber: string;
  paymentStatus: PaymentStatus;
  transactionRef: string;
  timestamp: number;
}): string {
  const canonical = `${payload.eventId}.${payload.orderNumber}.${payload.paymentStatus}.${payload.transactionRef}.${payload.timestamp}`;
  return crypto
    .createHmac('sha256', env.webhookHmacSecret)
    .update(canonical)
    .digest('hex');
}

export function verifyWebhookSignature(payload: {
  eventId: string;
  orderNumber: string;
  paymentStatus: PaymentStatus;
  transactionRef: string;
  timestamp: number;
  signature: string;
}): boolean {
  const expected = signWebhookPayload(payload);
  const a = Buffer.from(expected, 'hex');
  const b = Buffer.from(payload.signature, 'hex');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export async function processPaymentWebhook(input: {
  eventId: string;
  orderNumber: string;
  paymentStatus: PaymentStatus;
  transactionRef: string;
  timestamp: number;
  signature: string;
}) {
  if (!verifyWebhookSignature(input)) {
    throw new AppError(401, 'INVALID_WEBHOOK_SIGNATURE', 'Webhook HMAC signature mismatch');
  }

  const payment = await PaymentModel.findOne({ orderNumber: input.orderNumber.toUpperCase() });
  if (!payment) {
    throw new AppError(404, 'PAYMENT_NOT_FOUND', 'Payment record not found');
  }

  const alreadyProcessed = payment.webhookEvents.some((e) => e.eventId === input.eventId);
  if (alreadyProcessed) {
    return {
      duplicate: true,
      orderNumber: payment.orderNumber,
      paymentStatus: payment.status,
    };
  }

  payment.webhookEvents.push({
    eventId: input.eventId,
    receivedAt: new Date(),
    status: input.paymentStatus,
  });
  payment.status = input.paymentStatus;
  payment.transactionRef = input.transactionRef;
  await payment.save();

  const order = await OrderModel.findById(payment.orderId);
  if (order) {
    order.paymentStatus = input.paymentStatus;
    if (input.paymentStatus === 'PAID') {
      order.reservationExpiresAt = null;
      if (order.fulfillmentStatus === 'PENDING') {
        order.fulfillmentStatus = 'CONFIRMED';
      }
    }
    await order.save();

    if (input.paymentStatus === 'FAILED') {
      enqueueOrderEmail('PAYMENT_FAILED', order.guestEmail, {
        customerName: order.shippingAddress.fullName,
        orderNumber: order.orderNumber,
        totalPaisa: order.totalPaisa,
      });
    }
  }

  return {
    duplicate: false,
    orderNumber: payment.orderNumber,
    paymentStatus: payment.status,
  };
}

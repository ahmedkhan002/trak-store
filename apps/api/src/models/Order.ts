import mongoose, { Schema, type Document } from 'mongoose';
import {
  FULFILLMENT_STATUSES,
  PAYMENT_METHODS,
  PAYMENT_STATUSES,
  type FulfillmentStatus,
  type PaymentMethod,
  type PaymentStatus,
} from '@trak/shared';

export interface OrderItemSnapshot {
  productId: mongoose.Types.ObjectId;
  productSlug: string;
  title: string;
  variantSku: string;
  colorName: string;
  sizeEu: number;
  image: string;
  unitPricePaisa: number;
  quantity: number;
  lineTotalPaisa: number;
}

export interface OrderDocument extends Document {
  orderNumber: string;
  userId?: mongoose.Types.ObjectId | null;
  guestEmail: string;
  shippingAddress: {
    fullName: string;
    phone: string;
    province: string;
    city: string;
    area: string;
    landmark?: string;
    postalCode?: string;
  };
  items: OrderItemSnapshot[];
  subtotalPaisa: number;
  discountPaisa: number;
  shippingPaisa: number;
  totalPaisa: number;
  couponCode?: string | null;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  fulfillmentStatus: FulfillmentStatus;
  idempotencyKey: string;
  trackingNumber: string;
  reservationExpiresAt?: Date | null;
  refundedPaisa?: number;
  refundReason?: string;
  notes?: string;
  createdAt: Date;
  updatedAt: Date;
}

const orderSchema = new Schema<OrderDocument>(
  {
    orderNumber: { type: String, required: true, unique: true, uppercase: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', default: null, index: true },
    guestEmail: { type: String, required: true, lowercase: true, trim: true, index: true },
    shippingAddress: {
      fullName: { type: String, required: true },
      phone: { type: String, required: true },
      province: { type: String, required: true },
      city: { type: String, required: true },
      area: { type: String, required: true },
      landmark: { type: String, default: '' },
      postalCode: { type: String, default: '' },
    },
    items: [
      {
        productId: { type: Schema.Types.ObjectId, ref: 'Product', required: true },
        productSlug: { type: String, required: true },
        title: { type: String, required: true },
        variantSku: { type: String, required: true },
        colorName: { type: String, required: true },
        sizeEu: { type: Number, required: true },
        image: { type: String, required: true },
        unitPricePaisa: { type: Number, required: true },
        quantity: { type: Number, required: true },
        lineTotalPaisa: { type: Number, required: true },
      },
    ],
    subtotalPaisa: { type: Number, required: true },
    discountPaisa: { type: Number, required: true, default: 0 },
    shippingPaisa: { type: Number, required: true, default: 0 },
    totalPaisa: { type: Number, required: true },
    couponCode: { type: String, default: null },
    paymentMethod: { type: String, enum: PAYMENT_METHODS, required: true },
    paymentStatus: { type: String, enum: PAYMENT_STATUSES, default: 'PENDING', index: true },
    fulfillmentStatus: { type: String, enum: FULFILLMENT_STATUSES, default: 'PENDING', index: true },
    idempotencyKey: { type: String, required: true, unique: true },
    trackingNumber: { type: String, required: true, index: true },
    reservationExpiresAt: { type: Date, default: null, index: true },
    refundedPaisa: { type: Number, default: 0 },
    refundReason: { type: String, default: '' },
    notes: { type: String, default: '' },
  },
  { timestamps: true }
);

orderSchema.index({ createdAt: -1 });
orderSchema.index({ fulfillmentStatus: 1, createdAt: -1 });
orderSchema.index({ paymentStatus: 1, createdAt: -1 });
orderSchema.index({ userId: 1, createdAt: -1 });
orderSchema.index({ guestEmail: 1, createdAt: -1 });

export const OrderModel =
  (mongoose.models.Order as mongoose.Model<OrderDocument>) ||
  mongoose.model<OrderDocument>('Order', orderSchema);

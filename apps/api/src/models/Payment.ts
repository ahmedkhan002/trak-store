import mongoose, { Schema, type Document } from 'mongoose';
import { PAYMENT_METHODS, PAYMENT_STATUSES, type PaymentMethod, type PaymentStatus } from '@trak/shared';

export interface WebhookEventRecord {
  eventId: string;
  receivedAt: Date;
  status: PaymentStatus;
}

export interface PaymentDocument extends Document {
  orderId: mongoose.Types.ObjectId;
  orderNumber: string;
  method: PaymentMethod;
  status: PaymentStatus;
  amountPaisa: number;
  idempotencyKey: string;
  transactionRef: string;
  bankTransferRef?: string;
  bankProofUrl?: string;
  webhookEvents: WebhookEventRecord[];
  createdAt: Date;
  updatedAt: Date;
}

const paymentSchema = new Schema<PaymentDocument>(
  {
    orderId: { type: Schema.Types.ObjectId, ref: 'Order', required: true, index: true },
    orderNumber: { type: String, required: true, index: true },
    method: { type: String, enum: PAYMENT_METHODS, required: true },
    status: { type: String, enum: PAYMENT_STATUSES, default: 'PENDING' },
    amountPaisa: { type: Number, required: true },
    idempotencyKey: { type: String, required: true, unique: true },
    transactionRef: { type: String, required: true },
    bankTransferRef: { type: String, default: '' },
    bankProofUrl: { type: String, default: '' },
    webhookEvents: [
      {
        eventId: { type: String, required: true },
        receivedAt: { type: Date, required: true },
        status: { type: String, enum: PAYMENT_STATUSES, required: true },
      },
    ],
  },
  { timestamps: true }
);

export const PaymentModel =
  (mongoose.models.Payment as mongoose.Model<PaymentDocument>) ||
  mongoose.model<PaymentDocument>('Payment', paymentSchema);

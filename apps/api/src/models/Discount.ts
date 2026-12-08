import mongoose, { Schema, type Document } from 'mongoose';

export interface DiscountDocument extends Document {
  code: string;
  description: string;
  type: 'PERCENTAGE' | 'FIXED' | 'FREE_SHIPPING';
  value: number;
  minOrderPaisa: number;
  maxDiscountPaisa: number | null;
  usageLimit: number | null;
  usedCount: number;
  expiresAt: Date;
  active: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const discountSchema = new Schema<DiscountDocument>(
  {
    code: { type: String, required: true, unique: true, uppercase: true, trim: true },
    description: { type: String, required: true },
    type: { type: String, enum: ['PERCENTAGE', 'FIXED', 'FREE_SHIPPING'], required: true },
    value: { type: Number, required: true, min: 0 },
    minOrderPaisa: { type: Number, default: 0, min: 0 },
    maxDiscountPaisa: { type: Number, default: null },
    usageLimit: { type: Number, default: null },
    usedCount: { type: Number, default: 0, min: 0 },
    expiresAt: { type: Date, required: true, index: true },
    active: { type: Boolean, default: true, index: true },
  },
  { timestamps: true }
);

export const DiscountModel =
  (mongoose.models.Discount as mongoose.Model<DiscountDocument>) ||
  mongoose.model<DiscountDocument>('Discount', discountSchema);

import mongoose, { Schema, type Document } from 'mongoose';

export interface VariantDocument extends Document {
  productId: mongoose.Types.ObjectId;
  sku: string;
  colorName: string;
  colorHex: string;
  sizeEu: number;
  stock: number;
  lowStockThreshold: number;
  priceOverridePaisa: number | null;
  createdAt: Date;
  updatedAt: Date;
}

const variantSchema = new Schema<VariantDocument>(
  {
    productId: { type: Schema.Types.ObjectId, ref: 'Product', required: true, index: true },
    sku: { type: String, required: true, unique: true, uppercase: true, trim: true },
    colorName: { type: String, required: true, trim: true, index: true },
    colorHex: { type: String, required: true },
    sizeEu: { type: Number, required: true, index: true },
    stock: { type: Number, required: true, min: 0 },
    lowStockThreshold: { type: Number, default: 4, min: 0 },
    priceOverridePaisa: { type: Number, default: null },
  },
  { timestamps: true }
);

variantSchema.index({ productId: 1, colorName: 1, sizeEu: 1 }, { unique: true });
variantSchema.index({ colorName: 1, sizeEu: 1, stock: 1 });
variantSchema.index({ productId: 1, stock: 1 });

export const VariantModel =
  (mongoose.models.Variant as mongoose.Model<VariantDocument>) ||
  mongoose.model<VariantDocument>('Variant', variantSchema);

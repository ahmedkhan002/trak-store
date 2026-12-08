import mongoose, { Schema, type Document } from 'mongoose';

export interface StockMovementDocument extends Document {
  variantId: mongoose.Types.ObjectId;
  productId: mongoose.Types.ObjectId;
  sku: string;
  delta: number;
  previousStock: number;
  newStock: number;
  reason: 'RESTOCK' | 'CORRECTION' | 'DAMAGED' | 'RETURN' | 'RESERVE' | 'RESERVE_EXPIRED' | 'ORDER' | 'SEED';
  note: string;
  actorEmail: string;
  createdAt: Date;
}

const stockMovementSchema = new Schema<StockMovementDocument>(
  {
    variantId: { type: Schema.Types.ObjectId, ref: 'Variant', required: true, index: true },
    productId: { type: Schema.Types.ObjectId, ref: 'Product', required: true, index: true },
    sku: { type: String, required: true, index: true },
    delta: { type: Number, required: true },
    previousStock: { type: Number, required: true },
    newStock: { type: Number, required: true },
    reason: {
      type: String,
      enum: ['RESTOCK', 'CORRECTION', 'DAMAGED', 'RETURN', 'RESERVE', 'RESERVE_EXPIRED', 'ORDER', 'SEED'],
      required: true,
    },
    note: { type: String, default: '' },
    actorEmail: { type: String, required: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

stockMovementSchema.index({ createdAt: -1 });
stockMovementSchema.index({ productId: 1, createdAt: -1 });
stockMovementSchema.index({ sku: 1, createdAt: -1 });

export const StockMovementModel =
  (mongoose.models.StockMovement as mongoose.Model<StockMovementDocument>) ||
  mongoose.model<StockMovementDocument>('StockMovement', stockMovementSchema);

import mongoose, { Schema, type Document } from 'mongoose';

export interface CartItem {
  productId: mongoose.Types.ObjectId;
  variantSku: string;
  quantity: number;
}

export interface CartDocument extends Document {
  userId?: mongoose.Types.ObjectId | null;
  guestSessionId?: string | null;
  items: CartItem[];
  updatedAt: Date;
}

const cartSchema = new Schema<CartDocument>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User' },
    guestSessionId: { type: String },
    items: [
      {
        productId: { type: Schema.Types.ObjectId, ref: 'Product', required: true },
        variantSku: { type: String, required: true, uppercase: true },
        quantity: { type: Number, required: true, min: 1, max: 10 },
      },
    ],
  },
  { timestamps: true }
);

cartSchema.index(
  { userId: 1 },
  { unique: true, partialFilterExpression: { userId: { $type: 'objectId' } } }
);
cartSchema.index(
  { guestSessionId: 1 },
  { unique: true, partialFilterExpression: { guestSessionId: { $type: 'string' } } }
);

export const CartModel =
  (mongoose.models.Cart as mongoose.Model<CartDocument>) ||
  mongoose.model<CartDocument>('Cart', cartSchema);

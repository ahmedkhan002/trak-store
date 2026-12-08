import mongoose, { Schema, type Document } from 'mongoose';

export interface WishlistDocument extends Document {
  userId: mongoose.Types.ObjectId;
  productIds: mongoose.Types.ObjectId[];
  updatedAt: Date;
}

const wishlistSchema = new Schema<WishlistDocument>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    productIds: [{ type: Schema.Types.ObjectId, ref: 'Product' }],
  },
  { timestamps: true }
);

export const WishlistModel =
  (mongoose.models.Wishlist as mongoose.Model<WishlistDocument>) ||
  mongoose.model<WishlistDocument>('Wishlist', wishlistSchema);

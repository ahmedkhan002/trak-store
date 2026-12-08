import mongoose, { Schema, type Document } from 'mongoose';

export interface CollectionDocument extends Document {
  slug: string;
  title: string;
  subtitle: string;
  story: string;
  heroImage: string;
  isDrop: boolean;
  dropStartsAt: Date | null;
  dropEndsAt: Date | null;
  sortOrder: number;
  createdAt: Date;
  updatedAt: Date;
}

const collectionSchema = new Schema<CollectionDocument>(
  {
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    title: { type: String, required: true, trim: true },
    subtitle: { type: String, required: true, trim: true },
    story: { type: String, required: true },
    heroImage: { type: String, required: true },
    isDrop: { type: Boolean, default: false, index: true },
    dropStartsAt: { type: Date, default: null },
    dropEndsAt: { type: Date, default: null },
    sortOrder: { type: Number, default: 0, index: true },
  },
  { timestamps: true }
);

export const CollectionModel =
  (mongoose.models.Collection as mongoose.Model<CollectionDocument>) ||
  mongoose.model<CollectionDocument>('Collection', collectionSchema);

import mongoose, { Schema, type Document } from 'mongoose';

export interface ProductStory {
  kicker: string;
  origin: string;
  inspiration: string;
  materials: string[];
  construction: string;
  designDetails: string[];
}

export interface ProductDocument extends Document {
  title: string;
  slug: string;
  subtitle: string;
  description: string;
  category: string;
  collectionSlug: string;
  tags: string[];
  pricePaisa: number;
  compareAtPricePaisa: number | null;
  saleStartsAt: Date | null;
  saleEndsAt: Date | null;
  images: string[];
  imageAlts: string[];
  status: 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';
  isNewArrival: boolean;
  isFeatured: boolean;
  dropEndsAt: Date | null;
  story: ProductStory;
  seo: {
    metaTitle: string;
    metaDescription: string;
    ogImage: string;
  };
  ratingAverage: number;
  reviewCount: number;
  createdAt: Date;
  updatedAt: Date;
}

const productSchema = new Schema<ProductDocument>(
  {
    title: { type: String, required: true, trim: true },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    subtitle: { type: String, required: true, trim: true },
    description: { type: String, required: true },
    category: { type: String, required: true, index: true },
    collectionSlug: { type: String, required: true, index: true },
    tags: { type: [String], default: [], index: true },
    pricePaisa: { type: Number, required: true, min: 100, index: true },
    compareAtPricePaisa: { type: Number, default: null },
    saleStartsAt: { type: Date, default: null },
    saleEndsAt: { type: Date, default: null },
    images: { type: [String], required: true },
    imageAlts: { type: [String], default: [] },
    status: {
      type: String,
      enum: ['DRAFT', 'PUBLISHED', 'ARCHIVED'],
      default: 'PUBLISHED',
      index: true,
    },
    isNewArrival: { type: Boolean, default: false, index: true },
    isFeatured: { type: Boolean, default: false, index: true },
    dropEndsAt: { type: Date, default: null },
    story: {
      kicker: { type: String, required: true },
      origin: { type: String, required: true },
      inspiration: { type: String, required: true },
      materials: { type: [String], required: true },
      construction: { type: String, required: true },
      designDetails: { type: [String], required: true },
    },
    seo: {
      metaTitle: { type: String, default: '' },
      metaDescription: { type: String, default: '' },
      ogImage: { type: String, default: '' },
    },
    ratingAverage: { type: Number, default: 4.7 },
    reviewCount: { type: Number, default: 0 },
  },
  { timestamps: true }
);

productSchema.index({ title: 'text', subtitle: 'text', description: 'text', tags: 'text' });
productSchema.index({ status: 1, category: 1, pricePaisa: 1 });
productSchema.index({ status: 1, collectionSlug: 1, pricePaisa: 1 });
productSchema.index({ status: 1, isFeatured: -1, createdAt: -1 });
productSchema.index({ status: 1, createdAt: -1 });
productSchema.index({ status: 1, ratingAverage: -1 });

export const ProductModel =
  (mongoose.models.Product as mongoose.Model<ProductDocument>) ||
  mongoose.model<ProductDocument>('Product', productSchema);

import mongoose, { Schema, type Document } from 'mongoose';

export interface CmsContentDocument extends Document {
  key: string;
  announcementText: string;
  announcementLink: string;
  announcementStatus: 'DRAFT' | 'PUBLISHED';
  heroEyebrow: string;
  heroHeadline: string;
  heroSubheadline: string;
  heroCtaLabel: string;
  heroCtaHref: string;
  banners: Array<{
    id: string;
    title: string;
    subtitle: string;
    image: string;
    href: string;
    placement: 'HOME_TOP' | 'SHOP_HEADER' | 'DROPS_HERO';
    status: 'DRAFT' | 'PUBLISHED';
  }>;
  homepageSections: Array<{
    id: string;
    key: string;
    title: string;
    visible: boolean;
    status: 'DRAFT' | 'PUBLISHED';
  }>;
  faqs: Array<{ question: string; answer: string; category: string }>;
  journalArticles: Array<{
    slug: string;
    title: string;
    excerpt: string;
    body: string[];
    coverImage: string;
    author: string;
    publishedAt: string;
    readMinutes: number;
    tags: string[];
    seo?: {
      metaTitle: string;
      metaDescription: string;
      ogImage: string;
    };
  }>;
  updatedAt: Date;
}

const cmsContentSchema = new Schema<CmsContentDocument>(
  {
    key: { type: String, required: true, unique: true, default: 'global' },
    announcementText: { type: String, required: true },
    announcementLink: { type: String, required: true },
    announcementStatus: {
      type: String,
      enum: ['DRAFT', 'PUBLISHED'],
      default: 'PUBLISHED',
    },
    heroEyebrow: { type: String, required: true },
    heroHeadline: { type: String, required: true },
    heroSubheadline: { type: String, required: true },
    heroCtaLabel: { type: String, required: true },
    heroCtaHref: { type: String, required: true },
    banners: [
      {
        id: { type: String, required: true },
        title: { type: String, required: true },
        subtitle: { type: String, default: '' },
        image: { type: String, required: true },
        href: { type: String, required: true },
        placement: {
          type: String,
          enum: ['HOME_TOP', 'SHOP_HEADER', 'DROPS_HERO'],
          default: 'HOME_TOP',
        },
        status: { type: String, enum: ['DRAFT', 'PUBLISHED'], default: 'PUBLISHED' },
      },
    ],
    homepageSections: [
      {
        id: { type: String, required: true },
        key: { type: String, required: true },
        title: { type: String, required: true },
        visible: { type: Boolean, default: true },
        status: { type: String, enum: ['DRAFT', 'PUBLISHED'], default: 'PUBLISHED' },
      },
    ],
    faqs: [
      {
        question: { type: String, required: true },
        answer: { type: String, required: true },
        category: { type: String, required: true },
      },
    ],
    journalArticles: [
      {
        slug: { type: String, required: true },
        title: { type: String, required: true },
        excerpt: { type: String, required: true },
        body: { type: [String], required: true },
        coverImage: { type: String, required: true },
        author: { type: String, required: true },
        publishedAt: { type: String, required: true },
        readMinutes: { type: Number, required: true },
        tags: { type: [String], default: [] },
        seo: {
          metaTitle: { type: String, default: '' },
          metaDescription: { type: String, default: '' },
          ogImage: { type: String, default: '' },
        },
      },
    ],
  },
  { timestamps: true }
);

export const CmsContentModel =
  (mongoose.models.CmsContent as mongoose.Model<CmsContentDocument>) ||
  mongoose.model<CmsContentDocument>('CmsContent', cmsContentSchema);

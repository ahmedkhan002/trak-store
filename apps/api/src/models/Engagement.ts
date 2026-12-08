import mongoose, { Schema, type Document } from 'mongoose';

export interface NewsletterDocument extends Document {
  email: string;
  source: string;
  createdAt: Date;
}

const newsletterSchema = new Schema<NewsletterDocument>(
  {
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    source: { type: String, default: 'footer' },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

export const NewsletterModel =
  (mongoose.models.NewsletterSubscriber as mongoose.Model<NewsletterDocument>) ||
  mongoose.model<NewsletterDocument>('NewsletterSubscriber', newsletterSchema);

export interface DropNotificationDocument extends Document {
  email: string;
  productSlug: string;
  createdAt: Date;
}

const dropNotifySchema = new Schema<DropNotificationDocument>(
  {
    email: { type: String, required: true, lowercase: true, trim: true },
    productSlug: { type: String, required: true, lowercase: true, trim: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);
dropNotifySchema.index({ email: 1, productSlug: 1 }, { unique: true });

export const DropNotificationModel =
  (mongoose.models.DropNotification as mongoose.Model<DropNotificationDocument>) ||
  mongoose.model<DropNotificationDocument>('DropNotification', dropNotifySchema);

export interface ContactMessageDocument extends Document {
  name: string;
  email: string;
  orderNumber: string;
  message: string;
  createdAt: Date;
}

const contactSchema = new Schema<ContactMessageDocument>(
  {
    name: { type: String, required: true },
    email: { type: String, required: true, lowercase: true },
    orderNumber: { type: String, default: '' },
    message: { type: String, required: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

export const ContactMessageModel =
  (mongoose.models.ContactMessage as mongoose.Model<ContactMessageDocument>) ||
  mongoose.model<ContactMessageDocument>('ContactMessage', contactSchema);

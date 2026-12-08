import mongoose, { Schema, type Document } from 'mongoose';
import {
  FREE_SHIPPING_THRESHOLD_PAISA,
  PAKISTAN_CITY_RATES,
  type CityCourierRate,
} from '@trak/shared';

export interface StoreSettingsDocument extends Document {
  key: string;
  storeName: string;
  supportEmail: string;
  supportPhone: string;
  demoBannerText: string;
  freeShippingThresholdPaisa: number;
  defaultLowStockThreshold: number;
  cityRates: CityCourierRate[];
  updatedAt: Date;
}

const storeSettingsSchema = new Schema<StoreSettingsDocument>(
  {
    key: { type: String, required: true, unique: true, default: 'global' },
    storeName: { type: String, required: true, default: 'TRAK Footwear Atelier' },
    supportEmail: { type: String, required: true, default: 'support@trak.demo' },
    supportPhone: { type: String, required: true, default: '+923001234567' },
    demoBannerText: {
      type: String,
      required: true,
      default: 'Demo project, no real orders or payments',
    },
    freeShippingThresholdPaisa: {
      type: Number,
      required: true,
      default: FREE_SHIPPING_THRESHOLD_PAISA,
    },
    defaultLowStockThreshold: { type: Number, required: true, default: 4 },
    cityRates: {
      type: [
        {
          city: { type: String, required: true },
          province: { type: String, required: true },
          ratePaisa: { type: Number, required: true },
          etaDays: { type: String, required: true },
          courierName: { type: String, required: true },
        },
      ],
      default: () => PAKISTAN_CITY_RATES.map((c) => ({ ...c })),
    },
  },
  { timestamps: true }
);

export const StoreSettingsModel =
  (mongoose.models.StoreSettings as mongoose.Model<StoreSettingsDocument>) ||
  mongoose.model<StoreSettingsDocument>('StoreSettings', storeSettingsSchema);

import mongoose, { Schema, type Document } from 'mongoose';
import { ADMIN_ROLES, type AdminRole } from '@trak/shared';

export interface SavedAddress {
  _id?: mongoose.Types.ObjectId;
  label: string;
  fullName: string;
  phone: string;
  province: string;
  city: string;
  area: string;
  landmark?: string;
  postalCode?: string;
  isDefault: boolean;
}

export type UserRole = 'CUSTOMER' | AdminRole;

export interface UserDocument extends Document {
  name: string;
  email: string;
  passwordHash: string;
  role: UserRole;
  isActive: boolean;
  phone?: string;
  savedAddresses: SavedAddress[];
  notes: string[];
  refreshTokenHashes: string[];
  createdAt: Date;
  updatedAt: Date;
}

const addressSubSchema = new Schema<SavedAddress>(
  {
    label: { type: String, default: 'Primary' },
    fullName: { type: String, required: true },
    phone: { type: String, required: true },
    province: { type: String, required: true },
    city: { type: String, required: true },
    area: { type: String, required: true },
    landmark: { type: String, default: '' },
    postalCode: { type: String, default: '' },
    isDefault: { type: Boolean, default: false },
  },
  { _id: true }
);

const userSchema = new Schema<UserDocument>(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true },
    role: {
      type: String,
      enum: ['CUSTOMER', ...ADMIN_ROLES],
      default: 'CUSTOMER',
      index: true,
    },
    isActive: { type: Boolean, default: true, index: true },
    phone: { type: String, default: '' },
    savedAddresses: { type: [addressSubSchema], default: [] },
    notes: { type: [String], default: [] },
    refreshTokenHashes: { type: [String], default: [] },
  },
  { timestamps: true }
);

export const UserModel =
  (mongoose.models.User as mongoose.Model<UserDocument>) ||
  mongoose.model<UserDocument>('User', userSchema);

import mongoose, { Schema, type Document } from 'mongoose';

export interface ShipmentEvent {
  status: string;
  location: string;
  message: string;
  timestamp: Date;
}

export interface ShipmentDocument extends Document {
  orderId: mongoose.Types.ObjectId;
  orderNumber: string;
  trackingNumber: string;
  courierName: string;
  city: string;
  etaDays: string;
  ratePaisa: number;
  timeline: ShipmentEvent[];
  createdAt: Date;
  updatedAt: Date;
}

const shipmentSchema = new Schema<ShipmentDocument>(
  {
    orderId: { type: Schema.Types.ObjectId, ref: 'Order', required: true, unique: true },
    orderNumber: { type: String, required: true, index: true },
    trackingNumber: { type: String, required: true, unique: true },
    courierName: { type: String, required: true },
    city: { type: String, required: true },
    etaDays: { type: String, required: true },
    ratePaisa: { type: Number, required: true },
    timeline: [
      {
        status: { type: String, required: true },
        location: { type: String, required: true },
        message: { type: String, required: true },
        timestamp: { type: Date, required: true },
      },
    ],
  },
  { timestamps: true }
);

export const ShipmentModel =
  (mongoose.models.Shipment as mongoose.Model<ShipmentDocument>) ||
  mongoose.model<ShipmentDocument>('Shipment', shipmentSchema);

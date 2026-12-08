import crypto from 'node:crypto';
import { getCityCourierInfo, type FulfillmentStatus } from '@trak/shared';
import type { ShipmentEvent } from '../models/index.js';

export interface CourierQuote {
  city: string;
  province: string;
  courierName: string;
  etaDays: string;
  ratePaisa: number;
}

export interface ShippingProvider {
  readonly name: string;
  quote(city: string): CourierQuote;
  generateTrackingNumber(): string;
  buildInitialTimeline(city: string): ShipmentEvent[];
  createMilestone(status: FulfillmentStatus, city: string): ShipmentEvent;
  advanceTimelineOverTime(
    existing: ShipmentEvent[],
    status: FulfillmentStatus,
    city: string,
    createdAt: Date,
    now?: Date
  ): ShipmentEvent[];
}

export class MockPakistanCourierProvider implements ShippingProvider {
  readonly name = 'trak-pakistan-courier';

  quote(city: string): CourierQuote {
    const info = getCityCourierInfo(city);
    return {
      city: info.city,
      province: info.province,
      courierName: info.courierName,
      etaDays: info.etaDays,
      ratePaisa: info.ratePaisa,
    };
  }

  generateTrackingNumber(): string {
    const suffix = crypto.randomBytes(4).toString('hex').toUpperCase();
    return `TRKPK-${suffix}`;
  }

  buildInitialTimeline(city: string): ShipmentEvent[] {
    return [
      {
        status: 'ORDER_LOGGED',
        location: 'Karachi Studio Warehouse',
        message: `Order registered and queued for ${city} dispatch (simulated courier).`,
        timestamp: new Date(),
      },
    ];
  }

  createMilestone(status: FulfillmentStatus, city: string): ShipmentEvent {
    switch (status) {
      case 'CONFIRMED':
        return {
          status: 'CONFIRMED',
          location: 'Karachi Studio Warehouse',
          message: 'Order verified and assigned to footwear inspection bench.',
          timestamp: new Date(),
        };
      case 'PACKED':
        return {
          status: 'PACKED',
          location: 'Karachi Studio Warehouse',
          message: 'Pair hand-inspected, boxed with archival paper, and sealed for courier pickup.',
          timestamp: new Date(),
        };
      case 'SHIPPED':
        return {
          status: 'IN_TRANSIT',
          location: `En route to ${city}`,
          message: `Handed over to simulated courier partner for ${city} linehaul.`,
          timestamp: new Date(),
        };
      case 'DELIVERED':
        return {
          status: 'DELIVERED',
          location: city,
          message: 'Simulated delivery completed at recipient landmark.',
          timestamp: new Date(),
        };
      case 'CANCELLED':
        return {
          status: 'CANCELLED',
          location: 'Karachi Studio Warehouse',
          message: 'Shipment cancelled prior to handover; inventory restored.',
          timestamp: new Date(),
        };
      default:
        return {
          status: 'PENDING',
          location: 'Karachi Studio Warehouse',
          message: 'Awaiting processing.',
          timestamp: new Date(),
        };
    }
  }

  advanceTimelineOverTime(
    existing: ShipmentEvent[],
    status: FulfillmentStatus,
    city: string,
    createdAt: Date,
    now: Date = new Date()
  ): ShipmentEvent[] {
    if (status === 'CANCELLED') return existing;
    const elapsedHours = (now.getTime() - createdAt.getTime()) / (3600 * 1000);
    const result = [...existing];
    const hasStatus = (s: string) => result.some((e) => e.status === s);

    if (elapsedHours >= 4 && !hasStatus('HUB_SORTED') && status !== 'PENDING') {
      result.push({
        status: 'HUB_SORTED',
        location: 'Karachi Central Hub',
        message: `Parcel scanned at Karachi dispatch hub bound for ${city}.`,
        timestamp: new Date(createdAt.getTime() + 4 * 3600 * 1000),
      });
    }
    if (elapsedHours >= 24 && !hasStatus('LINEHAUL_SCAN') && (status === 'SHIPPED' || status === 'DELIVERED')) {
      result.push({
        status: 'LINEHAUL_SCAN',
        location: `${city} Regional Sorting Facility`,
        message: `Arrived at ${city} destination hub for out-for-delivery assignment.`,
        timestamp: new Date(createdAt.getTime() + 24 * 3600 * 1000),
      });
    }
    return result;
  }
}

export const shippingProvider: ShippingProvider = new MockPakistanCourierProvider();

export const getCourierQuote = (city: string) => shippingProvider.quote(city);
export const generateTrackingNumber = () => shippingProvider.generateTrackingNumber();
export const buildInitialShipmentTimeline = (city: string) =>
  shippingProvider.buildInitialTimeline(city);
export const createMilestoneForStatus = (status: FulfillmentStatus, city: string) =>
  shippingProvider.createMilestone(status, city);

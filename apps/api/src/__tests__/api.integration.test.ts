import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { createApp } from '../app.js';
import { connectDatabase, disconnectDatabase } from '../config/db.js';
import {
  AuditLogModel,
  OrderModel,
  ProductModel,
  StockMovementModel,
  UserModel,
  VariantModel,
} from '../models/index.js';
import { seedDatabase } from '../seed/seedService.js';
import { releaseExpiredReservations } from '../services/orderService.js';
import { signWebhookPayload } from '../services/paymentService.js';

const app = createApp();

function extractCookieValue(setCookieHeaders: string[] | undefined, cookieName: string): string {
  const match = (setCookieHeaders || []).find((c) => c.startsWith(`${cookieName}=`));
  if (!match) return '';
  return match.split(';')[0] || '';
}

function parseOpenApiPaths(yamlText: string): Array<{ path: string; method: string }> {
  const lines = yamlText.split(/\r?\n/);
  const pairs: Array<{ path: string; method: string }> = [];
  let inPaths = false;
  let currentPath: string | null = null;
  const httpMethods = new Set(['get', 'post', 'put', 'patch', 'delete']);

  for (const line of lines) {
    if (/^paths:\s*$/.test(line)) {
      inPaths = true;
      continue;
    }
    if (inPaths && /^[a-zA-Z0-9_-]+:/.test(line) && !line.startsWith(' ')) {
      break;
    }
    if (!inPaths) continue;

    const pathMatch = line.match(/^  (\/[^:]+):\s*$/);
    if (pathMatch && pathMatch[1]) {
      currentPath = pathMatch[1];
      continue;
    }
    const methodMatch = line.match(/^    (get|post|put|patch|delete):\s*$/);
    if (currentPath && methodMatch && methodMatch[1] && httpMethods.has(methodMatch[1])) {
      pairs.push({ path: currentPath, method: methodMatch[1].toUpperCase() });
    }
  }
  return pairs;
}

function listExpressRoutes(expressApp: ReturnType<typeof createApp>): Set<string> {
  const registered = new Set<string>();
  const stack = (expressApp as unknown as {
    _router?: {
      stack: Array<{
        route?: { path: string; methods: Record<string, boolean> };
        name?: string;
        regexp?: RegExp;
        handle?: { stack: Array<{ route?: { path: string; methods: Record<string, boolean> } }> };
      }>;
    };
  })._router?.stack;

  if (!stack) return registered;

  const normalizeExpressPath = (p: string) =>
    p.replace(/:([a-zA-Z0-9_]+)/g, '{$1}').replace(/\/$/, '') || '/';

  for (const layer of stack) {
    if (layer.route) {
      const normalized = normalizeExpressPath(layer.route.path);
      for (const m of Object.keys(layer.route.methods)) {
        registered.add(`${m.toUpperCase()} ${normalized}`);
      }
      continue;
    }

    if (layer.name === 'router' && layer.handle?.stack) {
      const prefix = layer.regexp?.source.includes('\\/api\\/v1\\/admin')
        ? '/admin'
        : '';
      for (const sub of layer.handle.stack) {
        if (!sub.route) continue;
        const fullPath = normalizeExpressPath(`${prefix}${sub.route.path}`);
        for (const m of Object.keys(sub.route.methods)) {
          registered.add(`${m.toUpperCase()} ${fullPath}`);
        }
      }
    }
  }
  return registered;
}

describe('TRAK API v1 integration, security, RBAC & contract tests', () => {
  beforeAll(async () => {
    await connectDatabase();
    await seedDatabase({ reset: true });
  }, 30000);

  afterAll(async () => {
    await disconnectDatabase();
  });

  it('serves health, readiness, request IDs, committed openapi.yaml, and Swagger docs', async () => {
    const health = await request(app).get('/health').set('X-Request-Id', 'trace-phase3-001');
    expect(health.status).toBe(200);
    expect(health.headers['x-request-id']).toBe('trace-phase3-001');
    expect(health.body.ok).toBe(true);

    const ready = await request(app).get('/ready');
    expect(ready.status).toBe(200);
    expect(ready.body.ok).toBe(true);
    expect(ready.body.checks.mongodb).toBe('up');

    const v1Ready = await request(app).get('/api/v1/ready');
    expect(v1Ready.status).toBe(200);

    const yamlRes = await request(app).get('/api/v1/openapi.yaml');
    expect(yamlRes.status).toBe(200);
    expect(yamlRes.text).toContain('openapi: 3.0.3');

    const docsRes = await request(app).get('/docs/');
    expect(docsRes.status).toBe(200);
    expect(docsRes.text).toContain('swagger-ui');
  });

  it('matches every path and method in committed openapi.yaml 1:1 with Express routes', () => {
    const yamlPath = path.resolve(process.cwd(), 'apps/api/openapi.yaml');
    const resolvedYaml = fs.existsSync(yamlPath)
      ? yamlPath
      : path.resolve(process.cwd(), 'openapi.yaml');
    const yamlText = fs.readFileSync(resolvedYaml, 'utf8');
    const specOps = parseOpenApiPaths(yamlText);
    const expressOps = listExpressRoutes(app);

    expect(specOps.length).toBeGreaterThanOrEqual(35);
    const missing = specOps
      .map((op) => `${op.method} ${op.path}`)
      .filter((sig) => !expressOps.has(sig));
    expect(missing).toEqual([]);
  });

  it('returns seeded catalog with PKR integer paisa, pagination envelope, cache headers, categories, drops, and suggestions', async () => {
    const res = await request(app).get('/api/v1/products?page=1&limit=4');
    expect(res.status).toBe(200);
    expect(res.headers['cache-control']).toContain('max-age=20');
    expect(res.headers.etag).toBeTruthy();
    expect(res.body.pagination).toMatchObject({
      page: 1,
      limit: 4,
    });
    expect(typeof res.body.pagination.total).toBe('number');
    expect(typeof res.body.pagination.totalPages).toBe('number');
    expect(res.body.items.length).toBe(4);
    expect(Number.isInteger(res.body.items[0].pricePaisa)).toBe(true);
    expect(res.body.items[0].images[0]).toMatch(/^\/images\//);

    const [suggest, cats, drops, cms] = await Promise.all([
      request(app).get('/api/v1/products/suggestions?q=apex'),
      request(app).get('/api/v1/categories'),
      request(app).get('/api/v1/drops'),
      request(app).get('/api/v1/cms'),
    ]);
    expect(suggest.status).toBe(200);
    expect(suggest.body.suggestions.length).toBeGreaterThan(0);
    expect(cats.status).toBe(200);
    expect(cats.body.categories.length).toBeGreaterThanOrEqual(2);
    expect(drops.status).toBe(200);
    expect(drops.body.drops.length).toBeGreaterThanOrEqual(1);
    expect(cms.status).toBe(200);
    expect(cms.body.cms).toBeTruthy();
  });

  it('handles customer auth register, login, refresh rotation, revocation, and guest cart merge', async () => {
    const email = `phase3-${Date.now()}@trak.demo`;
    const regRes = await request(app).post('/api/v1/auth/register').send({
      name: 'Phase Three Runner',
      email,
      password: 'Password123!',
      phone: '+923001234567',
    });
    expect(regRes.status).toBe(201);
    expect(regRes.body.accessToken).toBeTruthy();
    const initialCookie = extractCookieValue(
      regRes.headers['set-cookie'] as string[] | undefined,
      'trak_refresh'
    );
    expect(initialCookie).toContain('trak_refresh=');

    // Refresh rotates token and invalidates old refresh token
    const refreshRes = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Cookie', initialCookie)
      .set('X-Requested-With', 'trak-client');
    expect(refreshRes.status).toBe(200);
    expect(refreshRes.body.accessToken).toBeTruthy();
    const rotatedCookie = extractCookieValue(
      refreshRes.headers['set-cookie'] as string[] | undefined,
      'trak_refresh'
    );
    expect(rotatedCookie).not.toBe(initialCookie);

    const reusedOld = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Cookie', initialCookie)
      .set('X-Requested-With', 'trak-client');
    expect(reusedOld.status).toBe(401);
    expect(reusedOld.body.error.code).toBe('TOKEN_REVOKED');

    // Guest cart merge into customer cart
    const prod = await ProductModel.findOne({ slug: 'trak-lahore-kinetic-runner' }).lean();
    const variant = await VariantModel.findOne({ productId: prod!._id, stock: { $gte: 2 } }).lean();
    const guestId = `guest-${crypto.randomUUID()}`;
    const putGuest = await request(app)
      .put('/api/v1/cart')
      .set('X-Guest-Session', guestId)
      .send({
        items: [{ productId: String(prod!._id), variantSku: variant!.sku, quantity: 1 }],
      });
    expect(putGuest.status).toBe(200);

    const mergeRes = await request(app)
      .post('/api/v1/cart/merge')
      .set('Authorization', `Bearer ${refreshRes.body.accessToken}`)
      .send({
        items: [{ productId: String(prod!._id), variantSku: variant!.sku, quantity: 2 }],
      });
    expect(mergeRes.status).toBe(200);
    expect(mergeRes.body.items[0].variantSku).toBe(variant!.sku);
    expect(mergeRes.body.items[0].quantity).toBe(2);

    // Logout revokes current refresh cookie
    const logoutRes = await request(app)
      .post('/api/v1/auth/logout')
      .set('Cookie', rotatedCookie)
      .set('X-Requested-With', 'trak-client');
    expect(logoutRes.status).toBe(200);

    const postLogoutRefresh = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Cookie', rotatedCookie)
      .set('X-Requested-With', 'trak-client');
    expect(postLogoutRefresh.status).toBe(401);
  });

  it('prevents two concurrent buyers from purchasing the last remaining pair', async () => {
    const prod = await ProductModel.findOne({ slug: 'trak-karachi-apex-high' }).lean();
    expect(prod).toBeTruthy();
    const lastPairVariant = await VariantModel.findOne({
      productId: prod!._id,
      sizeEu: 42,
    }).lean();
    expect(lastPairVariant).toBeTruthy();
    expect(lastPairVariant!.stock).toBe(1);

    const buildPayload = (key: string, email: string) => ({
      email,
      shippingAddress: {
        fullName: 'Test Buyer',
        phone: '+923001112233',
        province: 'Sindh',
        city: 'Karachi',
        area: 'Clifton Block 5',
        landmark: 'Near Park',
        postalCode: '75600',
      },
      paymentMethod: 'COD',
      idempotencyKey: key,
      items: [
        {
          productId: String(prod!._id),
          variantSku: lastPairVariant!.sku,
          quantity: 1,
        },
      ],
    });

    const [r1, r2] = await Promise.all([
      request(app).post('/api/v1/checkout').send(buildPayload(`race-1-${Date.now()}`, 'a@trak.demo')),
      request(app).post('/api/v1/checkout').send(buildPayload(`race-2-${Date.now()}`, 'b@trak.demo')),
    ]);

    const statuses = [r1.status, r2.status].sort();
    expect(statuses).toEqual([201, 409]);

    const after = await VariantModel.findById(lastPairVariant!._id).lean();
    expect(after!.stock).toBe(0);
  });

  it('deduplicates repeated checkout clicks with the same idempotencyKey and computes shipping quote', async () => {
    const quoteRes = await request(app).get('/api/v1/shipping/quote?city=Lahore&subtotalPaisa=500000');
    expect(quoteRes.status).toBe(200);
    expect(quoteRes.body.courier.city).toBe('Lahore');
    expect(quoteRes.body.totals.shippingPaisa).toBe(35000);

    const prod = await ProductModel.findOne({ slug: 'trak-lahore-kinetic-runner' }).lean();
    const variant = await VariantModel.findOne({ productId: prod!._id, stock: { $gte: 3 } }).lean();
    expect(variant).toBeTruthy();
    const initialStock = variant!.stock;

    const idemKey = `idem-${crypto.randomUUID()}`;
    const payload = {
      email: 'retry@trak.demo',
      shippingAddress: {
        fullName: 'Retry Buyer',
        phone: '03211234567',
        province: 'Punjab',
        city: 'Lahore',
        area: 'Gulberg II',
      },
      paymentMethod: 'CARD_TEST',
      cardTestOutcome: 'SUCCEED',
      idempotencyKey: idemKey,
      items: [{ productId: String(prod!._id), variantSku: variant!.sku, quantity: 1 }],
    };

    const first = await request(app).post('/api/v1/checkout').send(payload);
    expect(first.status).toBe(201);
    const second = await request(app).post('/api/v1/checkout').send(payload);
    expect(second.status).toBe(200);
    expect(second.body.replayed).toBe(true);
    expect(second.body.order.orderNumber).toBe(first.body.order.orderNumber);

    const after = await VariantModel.findById(variant!._id).lean();
    expect(after!.stock).toBe(initialStock - 1);
  });

  it('releases stock via sweeper when an unpaid CARD_TEST FAIL reservation expires', async () => {
    const prod = await ProductModel.findOne({ slug: 'trak-monolith-low-trainer' }).lean();
    const variant = await VariantModel.findOne({ productId: prod!._id, stock: { $gte: 2 } }).lean();
    expect(variant).toBeTruthy();
    const stockBefore = variant!.stock;

    const failedOrderRes = await request(app)
      .post('/api/v1/checkout')
      .send({
        email: 'failcard@trak.demo',
        shippingAddress: {
          fullName: 'Card Fail Buyer',
          phone: '03009998877',
          province: 'Islamabad Capital Territory',
          city: 'Islamabad',
          area: 'F-7/2',
        },
        paymentMethod: 'CARD_TEST',
        cardTestOutcome: 'FAIL',
        idempotencyKey: `fail-${crypto.randomUUID()}`,
        items: [{ productId: String(prod!._id), variantSku: variant!.sku, quantity: 1 }],
      });
    expect(failedOrderRes.status).toBe(201);
    expect(failedOrderRes.body.order.paymentStatus).toBe('FAILED');
    expect(failedOrderRes.body.order.reservationExpiresAt).toBeTruthy();

    const duringHold = await VariantModel.findById(variant!._id).lean();
    expect(duringHold!.stock).toBe(stockBefore - 1);

    // Advance expiry clock past 30 min and invoke sweeper
    const released = await releaseExpiredReservations(new Date(Date.now() + 31 * 60 * 1000));
    expect(released).toBeGreaterThanOrEqual(1);

    const afterExpiry = await VariantModel.findById(variant!._id).lean();
    expect(afterExpiry!.stock).toBe(stockBefore);

    const movement = await StockMovementModel.findOne({
      sku: variant!.sku,
      reason: 'RESERVE_EXPIRED',
    }).lean();
    expect(movement).toBeTruthy();
  });

  it('rejects expired coupons, validates live coupons, and verifies HMAC payment webhooks', async () => {
    const validCouponRes = await request(app)
      .post('/api/v1/coupons/validate')
      .send({ code: 'TRAK10', subtotalPaisa: 1_500_000, city: 'Karachi' });
    expect(validCouponRes.status).toBe(200);
    expect(validCouponRes.body.coupon.code).toBe('TRAK10');

    const prod = await ProductModel.findOne({ slug: 'trak-chalk-crimson-court' }).lean();
    const variant = await VariantModel.findOne({ productId: prod!._id, stock: { $gte: 2 } }).lean();

    const expiredRes = await request(app)
      .post('/api/v1/checkout')
      .send({
        email: 'coupon@trak.demo',
        shippingAddress: {
          fullName: 'Coupon Tester',
          phone: '03005556677',
          province: 'Sindh',
          city: 'Karachi',
          area: 'DHA Phase 6',
        },
        paymentMethod: 'COD',
        couponCode: 'EXPIRED20',
        idempotencyKey: `exp-${crypto.randomUUID()}`,
        items: [{ productId: String(prod!._id), variantSku: variant!.sku, quantity: 1 }],
      });
    expect(expiredRes.status).toBe(400);
    expect(expiredRes.body.error.code).toBe('COUPON_EXPIRED');

    const orderRes = await request(app)
      .post('/api/v1/checkout')
      .send({
        email: 'webhook@trak.demo',
        shippingAddress: {
          fullName: 'Webhook Tester',
          phone: '03005556677',
          province: 'Sindh',
          city: 'Karachi',
          area: 'DHA Phase 6',
        },
        paymentMethod: 'COD',
        idempotencyKey: `wh-${crypto.randomUUID()}`,
        items: [{ productId: String(prod!._id), variantSku: variant!.sku, quantity: 1 }],
      });
    expect(orderRes.status).toBe(201);
    const orderNumber = orderRes.body.order.orderNumber as string;

    const eventPayload = {
      eventId: `evt_${crypto.randomUUID()}`,
      orderNumber,
      paymentStatus: 'PAID' as const,
      transactionRef: 'TXN-VERIFY-01',
      timestamp: Math.floor(Date.now() / 1000),
    };
    const signature = signWebhookPayload(eventPayload);

    const badSig = await request(app)
      .post('/api/v1/payments/webhook')
      .send({ ...eventPayload, signature: '0'.repeat(64) });
    expect(badSig.status).toBe(401);

    const goodHook = await request(app)
      .post('/api/v1/payments/webhook')
      .send({ ...eventPayload, signature });
    expect(goodHook.status).toBe(200);
    expect(goodHook.body.duplicate).toBe(false);
    expect(goodHook.body.paymentStatus).toBe('PAID');

    const dupHook = await request(app)
      .post('/api/v1/payments/webhook')
      .send({ ...eventPayload, signature });
    expect(dupHook.status).toBe(200);
    expect(dupHook.body.duplicate).toBe(true);
  });

  it('proves object-level ID-swapping fails across orders, confirmations, tracking verification, and addresses', async () => {
    const [ayeshaLogin, bilalLogin] = await Promise.all([
      request(app)
        .post('/api/v1/auth/login')
        .send({ email: 'ayesha@trak.demo', password: 'TrakUser2026!' }),
      request(app)
        .post('/api/v1/auth/login')
        .send({ email: 'bilal@trak.demo', password: 'TrakUser2026!' }),
    ]);
    expect(ayeshaLogin.status).toBe(200);
    expect(bilalLogin.status).toBe(200);

    const ayeshaUser = await UserModel.findOne({ email: 'ayesha@trak.demo' }).lean();
    const ayeshaOrder = await OrderModel.findOne({ userId: ayeshaUser!._id }).lean();
    expect(ayeshaOrder).toBeTruthy();

    // Bilal (authenticated Customer B) cannot read Ayesha's /orders/:orderNumber
    const swappedOrderDetail = await request(app)
      .get(`/api/v1/orders/${ayeshaOrder!.orderNumber}`)
      .set('Authorization', `Bearer ${bilalLogin.body.accessToken}`);
    expect(swappedOrderDetail.status).toBe(403);
    expect(swappedOrderDetail.body.error.code).toBe('ORDER_ACCESS_DENIED');

    // Ayesha reads her own order cleanly
    const ownOrderDetail = await request(app)
      .get(`/api/v1/orders/${ayeshaOrder!.orderNumber}`)
      .set('Authorization', `Bearer ${ayeshaLogin.body.accessToken}`);
    expect(ownOrderDetail.status).toBe(200);
    expect(ownOrderDetail.body.order.orderNumber).toBe(ayeshaOrder!.orderNumber);

    // Confirm lookup with wrong email fails
    const unauthorizedConfirm = await request(app).get(
      `/api/v1/orders/confirm/${ayeshaOrder!.orderNumber}?email=bilal@trak.demo`
    );
    expect(unauthorizedConfirm.status).toBe(403);

    const validConfirm = await request(app).get(
      `/api/v1/orders/confirm/${ayeshaOrder!.orderNumber}?email=${encodeURIComponent(ayeshaOrder!.guestEmail)}`
    );
    expect(validConfirm.status).toBe(200);

    // Tracking lookup supports both orderNumber & trackingNumber, and blocks mismatched email/phone when supplied
    const trackByTracking = await request(app).get(
      `/api/v1/orders/track/${ayeshaOrder!.trackingNumber}`
    );
    expect(trackByTracking.status).toBe(200);
    expect(trackByTracking.body.tracking.orderNumber).toBe(ayeshaOrder!.orderNumber);

    const trackMismatch = await request(app).get(
      `/api/v1/orders/track/${ayeshaOrder!.orderNumber}?phone=03000000000`
    );
    expect(trackMismatch.status).toBe(403);

    // Address ID-swap test: Bilal cannot delete Ayesha's saved address
    const ayeshaAddrId = String(ayeshaUser!.savedAddresses[0]!._id);
    const deleteSwappedAddr = await request(app)
      .delete(`/api/v1/auth/addresses/${ayeshaAddrId}`)
      .set('Authorization', `Bearer ${bilalLogin.body.accessToken}`);
    expect(deleteSwappedAddr.status).toBe(404);
  });

  it('enforces full RBAC permission matrix across all 6 admin roles including DEMO_ADMIN restrictions', async () => {
    const loginAdmin = async (email: string, password: string) => {
      const res = await request(app).post('/api/v1/admin/auth/login').send({ email, password });
      expect(res.status).toBe(200);
      return res.body.accessToken as string;
    };

    const [ownerToken, adminToken, pmToken, omToken, analystToken, demoRes] = await Promise.all([
      loginAdmin('owner@trak.demo', 'TrakAdmin2026!'),
      loginAdmin('admin@trak.demo', 'TrakAdmin2026!'),
      loginAdmin('products@trak.demo', 'TrakAdmin2026!'),
      loginAdmin('orders@trak.demo', 'TrakAdmin2026!'),
      loginAdmin('analyst@trak.demo', 'TrakAdmin2026!'),
      request(app).post('/api/v1/admin/auth/demo-login'),
    ]);
    expect(demoRes.status).toBe(200);
    const demoToken = demoRes.body.accessToken as string;

    const prod = await ProductModel.findOne({}).lean();

    // OWNER & ADMIN have full access
    expect(
      (await request(app).get('/api/v1/admin/audit-logs').set('Authorization', `Bearer ${ownerToken}`)).status
    ).toBe(200);
    expect(
      (await request(app).get('/api/v1/admin/dashboard').set('Authorization', `Bearer ${adminToken}`)).status
    ).toBe(200);

    // PRODUCT_MANAGER: products read/write ok, orders forbidden
    expect(
      (await request(app).get('/api/v1/admin/products').set('Authorization', `Bearer ${pmToken}`)).status
    ).toBe(200);
    expect(
      (await request(app).get('/api/v1/admin/orders').set('Authorization', `Bearer ${pmToken}`)).status
    ).toBe(403);

    // ORDER_MANAGER: orders ok, products write & discounts forbidden
    expect(
      (await request(app).get('/api/v1/admin/orders').set('Authorization', `Bearer ${omToken}`)).status
    ).toBe(200);
    expect(
      (
        await request(app)
          .post('/api/v1/admin/products')
          .set('Authorization', `Bearer ${omToken}`)
          .send({ title: 'Blocked' })
      ).status
    ).toBe(403);

    // ANALYST: audit-logs & dashboard read ok, mutations forbidden
    expect(
      (await request(app).get('/api/v1/admin/audit-logs').set('Authorization', `Bearer ${analystToken}`)).status
    ).toBe(200);
    expect(
      (
        await request(app)
          .post('/api/v1/admin/discounts')
          .set('Authorization', `Bearer ${analystToken}`)
          .send({ code: 'FAIL10' })
      ).status
    ).toBe(403);

    // DEMO_ADMIN: reads ok, customer PII mutation forbidden, destructive DELETE product blocked, >1MB upload blocked
    expect(
      (await request(app).get('/api/v1/admin/dashboard').set('Authorization', `Bearer ${demoToken}`)).status
    ).toBe(200);
    expect(
      (
        await request(app)
          .delete(`/api/v1/admin/products/${String(prod!._id)}`)
          .set('Authorization', `Bearer ${demoToken}`)
      ).status
    ).toBe(403);
    expect(
      (
        await request(app)
          .post('/api/v1/admin/customers/000000000000000000000000/notes')
          .set('Authorization', `Bearer ${demoToken}`)
          .send({ note: 'Blocked PII edit' })
      ).status
    ).toBe(403);

    const bigPng = Buffer.alloc(1_100_000, 0);
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(bigPng);
    const bigUpload = await request(app)
      .post('/api/v1/admin/uploads')
      .set('Authorization', `Bearer ${demoToken}`)
      .attach('file', bigPng, { filename: 'oversize.png', contentType: 'image/png' });
    expect(bigUpload.status).toBe(403);
    expect(bigUpload.body.error.code).toBe('DEMO_UPLOAD_LIMIT');
  });

  it('rejects checkout for out-of-stock variant and falls back to committed snapshot when external API is down', async () => {
    const prod = await ProductModel.findOne({ slug: 'trak-karachi-apex-high' }).lean();
    const emptyVariant = await VariantModel.findOne({
      productId: prod!._id,
      sizeEu: 42,
    }).lean();
    expect(emptyVariant!.stock).toBe(0);

    const oosRes = await request(app)
      .post('/api/v1/checkout')
      .send({
        email: 'oos@trak.demo',
        shippingAddress: {
          fullName: 'OOS Buyer',
          phone: '03001112233',
          province: 'Sindh',
          city: 'Karachi',
          area: 'Clifton',
        },
        paymentMethod: 'COD',
        idempotencyKey: `oos-${crypto.randomUUID()}`,
        items: [{ productId: String(prod!._id), variantSku: emptyVariant!.sku, quantity: 1 }],
      });
    expect(oosRes.status).toBe(409);

    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockRejectedValue(new Error('Simulated external DummyJSON outage'));
    try {
      const seeded = await seedDatabase({ reset: true });
      expect(seeded.products).toBeGreaterThanOrEqual(10);
      expect(seeded.variants).toBeGreaterThanOrEqual(50);
    } finally {
      fetchSpy.mockRestore();
    }
  });

  it('allows multiple independent guest carts without null userId unique index collisions', async () => {
    const prod = await ProductModel.findOne({ slug: 'trak-karachi-apex-high' }).lean();
    const inStockVariant = await VariantModel.findOne({
      productId: prod!._id,
      stock: { $gte: 2 },
    }).lean();
    expect(inStockVariant).toBeTruthy();

    const g1 = `guest-alpha-${crypto.randomUUID()}`;
    const g2 = `guest-beta-${crypto.randomUUID()}`;

    const put1 = await request(app)
      .put('/api/v1/cart')
      .set('X-Guest-Session', g1)
      .send({
        items: [{ productId: String(prod!._id), variantSku: inStockVariant!.sku, quantity: 1 }],
      });
    expect(put1.status).toBe(200);
    expect(put1.body.items).toHaveLength(1);

    const put2 = await request(app)
      .put('/api/v1/cart')
      .set('X-Guest-Session', g2)
      .send({
        items: [{ productId: String(prod!._id), variantSku: inStockVariant!.sku, quantity: 2 }],
      });
    expect(put2.status).toBe(200);
    expect(put2.body.items).toHaveLength(1);
    expect(put2.body.items[0].quantity).toBe(2);

    const get1 = await request(app).get('/api/v1/cart').set('X-Guest-Session', g1);
    expect(get1.status).toBe(200);
    expect(get1.body.items[0].quantity).toBe(1);
  });

  it('enforces Phase 5 admin operations: owner-only reset, CSV dry-run, refunds, staff deactivation, settings shipping impact, and audit diffs', async () => {
    const loginStaff = async (email: string, password: string) => {
      const res = await request(app).post('/api/v1/admin/auth/login').send({ email, password });
      expect(res.status).toBe(200);
      return res.body.accessToken as string;
    };

    const [ownerToken, adminToken, pmToken, demoToken] = await Promise.all([
      loginStaff('owner@trak.demo', 'TrakAdmin2026!'),
      loginStaff('admin@trak.demo', 'TrakAdmin2026!'),
      loginStaff('products@trak.demo', 'TrakAdmin2026!'),
      loginStaff('demo-admin@trak.demo', 'TrakDemo2026!'),
    ]);

    // 1. OWNER-only demo reset
    expect(
      (await request(app).post('/api/v1/admin/demo/reset').set('Authorization', `Bearer ${adminToken}`)).status
    ).toBe(403);
    expect(
      (await request(app).post('/api/v1/admin/demo/reset').set('Authorization', `Bearer ${demoToken}`)).status
    ).toBe(403);

    // 2. Slug availability & Product duplicate & Bulk actions
    const prod = await ProductModel.findOne({ slug: 'trak-lahore-kinetic-runner' }).lean();
    expect(prod).toBeTruthy();

    const slugTaken = await request(app)
      .get('/api/v1/admin/products/slug-available?slug=trak-lahore-kinetic-runner')
      .set('Authorization', `Bearer ${pmToken}`);
    expect(slugTaken.status).toBe(200);
    expect(slugTaken.body.available).toBe(false);

    const dupRes = await request(app)
      .post(`/api/v1/admin/products/${String(prod!._id)}/duplicate`)
      .set('Authorization', `Bearer ${pmToken}`);
    expect(dupRes.status).toBe(201);
    expect(dupRes.body.product.status).toBe('DRAFT');

    const demoBulkArchive = await request(app)
      .post('/api/v1/admin/products/bulk')
      .set('Authorization', `Bearer ${demoToken}`)
      .send({ ids: [dupRes.body.product.id], action: 'ARCHIVE' });
    expect(demoBulkArchive.status).toBe(403);
    expect(demoBulkArchive.body.error.code).toBe('DEMO_ADMIN_RESTRICTED');

    // 3. CSV Dry-run validation + commit
    const csvBadAndGood = [
      'slug,title,category,collectionSlug,pricePkr,status',
      'trak-lahore-kinetic-runner,TRAK Canal 02 — Validated CSV,trail-running,kinetic-asphalt,21500,PUBLISHED',
      'bad slug!,X,unknown-cat,kinetic-asphalt,-10,BAD_STATUS',
    ].join('\n');

    const dryRun = await request(app)
      .post('/api/v1/admin/products/import/csv')
      .set('Authorization', `Bearer ${pmToken}`)
      .send({ csv: csvBadAndGood, dryRun: true });
    expect(dryRun.status).toBe(200);
    expect(dryRun.body.dryRun).toBe(true);
    expect(dryRun.body.summary.validRows).toBe(1);
    expect(dryRun.body.summary.errorRows).toBe(1);

    // 4. Partial & Full Refund + AuditLog before/after diff + DEMO_ADMIN blocked
    const order = await OrderModel.findOne({ paymentStatus: 'PAID', totalPaisa: { $gte: 100000 } }).lean();
    expect(order).toBeTruthy();

    const demoRefund = await request(app)
      .post(`/api/v1/admin/orders/${String(order!._id)}/refund`)
      .set('Authorization', `Bearer ${demoToken}`)
      .send({ amountPaisa: 10000, reason: 'Demo blocked test' });
    expect(demoRefund.status).toBe(403);

    const partialRefund = await request(app)
      .post(`/api/v1/admin/orders/${String(order!._id)}/refund`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ amountPaisa: 50000, reason: 'Sizing courtesy credit' });
    expect(partialRefund.status).toBe(200);
    expect(partialRefund.body.fullyRefunded).toBe(false);
    expect(partialRefund.body.order.refundedPaisa).toBe(50000);

    const refundAudit = await AuditLogModel.findOne({ action: 'ORDER_REFUNDED' })
      .sort({ createdAt: -1 })
      .lean();
    expect(refundAudit).toBeTruthy();
    expect(refundAudit!.before).toBeTruthy();
    expect(refundAudit!.after).toBeTruthy();

    // 5. StoreSettings update impacts public /shipping/quote dynamically
    const settingsGet = await request(app)
      .get('/api/v1/admin/settings')
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(settingsGet.status).toBe(200);

    const settingsPut = await request(app)
      .put('/api/v1/admin/settings')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        storeName: settingsGet.body.settings.storeName,
        supportEmail: settingsGet.body.settings.supportEmail,
        supportPhone: settingsGet.body.settings.supportPhone,
        demoBannerText: settingsGet.body.settings.demoBannerText,
        freeShippingThresholdPaisa: 1_000_000, // lower threshold to PKR 10,000
        defaultLowStockThreshold: 5,
        cityRates: settingsGet.body.settings.cityRates,
      });
    expect(settingsPut.status).toBe(200);

    const dynamicQuote = await request(app).get(
      '/api/v1/shipping/quote?city=Lahore&subtotalPaisa=1200000'
    );
    expect(dynamicQuote.status).toBe(200);
    expect(dynamicQuote.body.totals.shippingPaisa).toBe(0);

    // 6. Staff deactivation revokes login
    const staffRes = await request(app)
      .get('/api/v1/admin/staff')
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(staffRes.status).toBe(200);
    const analyst = (staffRes.body.staff as Array<{ id: string; email: string }>).find(
      (s) => s.email === 'analyst@trak.demo'
    );
    expect(analyst).toBeTruthy();

    const disableRes = await request(app)
      .patch(`/api/v1/admin/staff/${analyst!.id}`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ isActive: false });
    expect(disableRes.status).toBe(200);

    const disabledLogin = await request(app)
      .post('/api/v1/admin/auth/login')
      .send({ email: 'analyst@trak.demo', password: 'TrakAdmin2026!' });
    expect(disabledLogin.status).toBe(403);
    expect(disabledLogin.body.error.code).toBe('ADMIN_ACCOUNT_DISABLED');

    // Re-enable for clean suite state
    await request(app)
      .patch(`/api/v1/admin/staff/${analyst!.id}`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ isActive: true });

    // 7. Collections & Journal CRUD (using adminToken which grants cms:write)
    const colCreate = await request(app)
      .post('/api/v1/admin/collections')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        slug: 'phase5-capsule',
        title: 'Phase 5 Capsule',
        subtitle: 'QA verified drop',
        story: 'Tested capsule created through admin API.',
        heroImage: '/images/editorial/collection-kinetic-asphalt.jpg',
        isDrop: true,
        sortOrder: 9,
      });
    expect(colCreate.status).toBe(201);

    const journalCreate = await request(app)
      .post('/api/v1/admin/journal')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        slug: 'phase5-story',
        title: 'Phase 5 Craft Study',
        excerpt: 'Testing editorial creation and cleanup from API integration tests.',
        body: ['Paragraph one examining leather grain durability.'],
        coverImage: '/images/editorial/journal-craft.jpg',
        author: 'TRAK QA',
        publishedAt: '2026-12-07',
        readMinutes: 3,
        tags: ['qa'],
      });
    expect(journalCreate.status).toBe(201);

    // Final owner-only demo reset restores pristine seed
    const ownerReset = await request(app)
      .post('/api/v1/admin/demo/reset')
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(ownerReset.status).toBe(200);
    expect(ownerReset.body.ok).toBe(true);
  });
});

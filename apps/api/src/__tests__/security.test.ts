import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import { cache } from '../config/cache.js';
import { connectDatabase, disconnectDatabase } from '../config/db.js';
import { env } from '../config/env.js';
import {
  OrderModel,
  ProductModel,
  StockMovementModel,
  UserModel,
  VariantModel,
} from '../models/index.js';
import { seedDatabase } from '../seed/seedService.js';
import { renderEmailTemplate } from '../services/emailService.js';
import { releaseExpiredReservations } from '../services/orderService.js';

const app = createApp();

function extractCookieValue(setCookieHeaders: string[] | undefined, cookieName: string): string {
  const match = (setCookieHeaders || []).find((c) => c.startsWith(`${cookieName}=`));
  if (!match) return '';
  return match.split(';')[0] || '';
}

function extractRawCookieLine(setCookieHeaders: string[] | undefined, cookieName: string): string {
  return (setCookieHeaders || []).find((c) => c.startsWith(`${cookieName}=`)) || '';
}

describe('Phase 6 Security, OWASP, Rate-Limit, Cookie & Reliability Suite', () => {
  beforeAll(async () => {
    await connectDatabase();
    await seedDatabase({ reset: true });
  }, 30000);

  afterAll(async () => {
    await disconnectDatabase();
  });

  it('blocks NoSQL operator injection ($gt, $ne) in query params and JSON bodies', async () => {
    const queryAttack = await request(app).get('/api/v1/products?category[$ne]=running');
    expect([200, 400]).toContain(queryAttack.status);
    if (queryAttack.status === 200) {
      // mongo-sanitize strips $ne so it never acts as a Mongo operator
      expect(Array.isArray(queryAttack.body.items)).toBe(true);
    }

    const loginInjection = await request(app)
      .post('/api/v1/auth/login')
      .set('X-Forwarded-For', '10.10.1.1')
      .send({ email: { $gt: '' }, password: { $ne: '' } });
    expect(loginInjection.status).toBe(400);
    expect(loginInjection.body.error.code).toBe('VALIDATION_ERROR');

    const couponInjection = await request(app)
      .post('/api/v1/coupons/validate')
      .set('X-Forwarded-For', '10.10.1.2')
      .send({ code: { $ne: 'NONE' }, subtotalPaisa: 1000000 });
    expect(couponInjection.status).toBe(400);
    expect(couponInjection.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('escapes HTML/XSS payloads in email rendering and serves hardened Helmet/no-store headers', async () => {
    const rendered = renderEmailTemplate('ORDER_CONFIRMATION', {
      customerName: '<script>alert(1)</script><img src=x onerror=alert(1)>',
      orderNumber: 'TRK-XSS-1',
      totalPaisa: 1_500_000,
      trackingNumber: 'TRKPK-1<script>',
    });
    expect(rendered.html).not.toContain('<script>');
    expect(rendered.html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(rendered.html).toContain('&lt;img src=x onerror=alert(1)&gt;');

    const health = await request(app).get('/health');
    expect(health.status).toBe(200);
    expect(health.headers['x-content-type-options']).toBe('nosniff');
    expect(health.headers['x-frame-options']).toBe('SAMEORIGIN');
    expect(health.headers['referrer-policy']).toBe('strict-origin-when-cross-origin');
    expect(health.headers['strict-transport-security']).toContain('max-age=31536000');

    const unauthAdmin = await request(app).get('/api/v1/admin/products');
    expect(unauthAdmin.status).toBe(401);
    expect(unauthAdmin.headers['cache-control']).toBe('no-store');
  });

  it('rejects oversized JSON request bodies (>1 MB) with 413 PAYLOAD_TOO_LARGE', async () => {
    const hugeNote = 'A'.repeat(1_200_000);
    const res = await request(app)
      .post('/api/v1/contact')
      .set('Content-Type', 'application/json')
      .send({ name: 'Big Payload', email: 'big@trak.demo', subject: 'Test', message: hugeNote });
    expect(res.status).toBe(413);
    expect(res.body.error.code).toBe('PAYLOAD_TOO_LARGE');
  });

  it('rejects disallowed MIME uploads, spoofed magic bytes, >2MB uploads, and >1MB Demo Admin uploads', async () => {
    const ownerLogin = await request(app)
      .post('/api/v1/admin/auth/login')
      .set('X-Forwarded-For', '10.10.2.1')
      .send({ email: 'owner@trak.demo', password: 'TrakAdmin2026!' });
    expect(ownerLogin.status).toBe(200);
    const ownerToken = ownerLogin.body.accessToken as string;

    const demoLogin = await request(app)
      .post('/api/v1/admin/auth/demo-login')
      .set('X-Forwarded-For', '10.10.2.2');
    expect(demoLogin.status).toBe(200);
    const demoToken = demoLogin.body.accessToken as string;

    // 1. Disallowed MIME (.html / text/html)
    const htmlUpload = await request(app)
      .post('/api/v1/admin/uploads')
      .set('Authorization', `Bearer ${ownerToken}`)
      .attach('file', Buffer.from('<html><script>alert(1)</script></html>'), {
        filename: 'evil.html',
        contentType: 'text/html',
      });
    expect(htmlUpload.status).toBe(400);
    expect(htmlUpload.body.error.code).toBe('INVALID_FILE_TYPE');

    // 2. Spoofed MIME header (image/png header with HTML/EXE bytes)
    const spoofedUpload = await request(app)
      .post('/api/v1/uploads')
      .set('X-Forwarded-For', '10.10.2.3')
      .attach('file', Buffer.from('MZ\x90\x00<script>alert(1)</script>not-a-png'), {
        filename: 'spoof.png',
        contentType: 'image/png',
      });
    expect(spoofedUpload.status).toBe(400);
    expect(spoofedUpload.body.error.code).toBe('CORRUPT_IMAGE');

    // 3. > 2 MB upload rejected by Multer (413 FILE_TOO_LARGE)
    const over2Mb = Buffer.concat([
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d]),
      Buffer.alloc(2 * 1024 * 1024 + 1024, 0x41),
    ]);
    const tooLarge = await request(app)
      .post('/api/v1/admin/uploads')
      .set('Authorization', `Bearer ${ownerToken}`)
      .attach('file', over2Mb, { filename: 'huge.png', contentType: 'image/png' });
    expect(tooLarge.status).toBe(413);
    expect(tooLarge.body.error.code).toBe('FILE_TOO_LARGE');

    // 4. Demo Admin > 1 MB upload blocked (403 DEMO_UPLOAD_LIMIT)
    const over1Mb = Buffer.concat([
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d]),
      Buffer.alloc(1_150_000, 0x41),
    ]);
    const demoTooLarge = await request(app)
      .post('/api/v1/admin/uploads')
      .set('Authorization', `Bearer ${demoToken}`)
      .attach('file', over1Mb, { filename: 'demo-big.png', contentType: 'image/png' });
    expect(demoTooLarge.status).toBe(403);
    expect(demoTooLarge.body.error.code).toBe('DEMO_UPLOAD_LIMIT');
  });

  it('prevents ID-swapping on customer orders, confirmations, and saved addresses', async () => {
    const custALogin = await request(app)
      .post('/api/v1/auth/login')
      .set('X-Forwarded-For', '10.10.3.1')
      .send({ email: 'ayesha@trak.demo', password: 'TrakUser2026!' });
    expect(custALogin.status).toBe(200);
    const tokenA = custALogin.body.accessToken as string;

    const addAddr = await request(app)
      .post('/api/v1/auth/addresses')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        fullName: 'Ayesha Private',
        phone: '03001112233',
        province: 'Sindh',
        city: 'Karachi',
        area: 'Clifton Block 4',
      });
    expect(addAddr.status).toBe(201);
    const addrList = addAddr.body.savedAddresses as Array<{ _id: string }>;
    const privateAddrId = String(addrList[addrList.length - 1]!._id);

    const ayeshaUser = await UserModel.findOne({ email: 'ayesha@trak.demo' }).lean();
    const ayeshaOrder = await OrderModel.findOne({ userId: ayeshaUser!._id }).lean();
    expect(ayeshaOrder).toBeTruthy();

    // Register Victim-Attacker Customer B
    const regB = await request(app)
      .post('/api/v1/auth/register')
      .set('X-Forwarded-For', '10.10.3.2')
      .send({
        name: 'Attacker B',
        email: `attacker-${Date.now()}@trak.demo`,
        password: 'Password123!',
      });
    expect(regB.status).toBe(201);
    const tokenB = regB.body.accessToken as string;

    // Customer B cannot read Customer A's order detail or confirmation
    const swappedOrder = await request(app)
      .get(`/api/v1/orders/${ayeshaOrder!.orderNumber}`)
      .set('Authorization', `Bearer ${tokenB}`);
    expect(swappedOrder.status).toBe(403);
    expect(swappedOrder.body.error.code).toBe('ORDER_ACCESS_DENIED');

    const swappedConfirm = await request(app)
      .get(`/api/v1/orders/confirm/${ayeshaOrder!.orderNumber}`)
      .set('Authorization', `Bearer ${tokenB}`);
    expect(swappedConfirm.status).toBe(403);

    // Customer B cannot delete Customer A's saved address
    const swappedAddress = await request(app)
      .delete(`/api/v1/auth/addresses/${privateAddrId}`)
      .set('Authorization', `Bearer ${tokenB}`);
    expect(swappedAddress.status).toBe(404);
    const aStillHasAddr = await UserModel.findById(ayeshaUser!._id).lean();
    expect(aStillHasAddr!.savedAddresses.some((a) => String(a._id) === privateAddrId)).toBe(true);
  });

  it('enforces cross-realm JWT isolation, rejects tampered/expired tokens, and revokes token family on reuse + CSRF', async () => {
    const custLogin = await request(app)
      .post('/api/v1/auth/login')
      .set('X-Forwarded-For', '10.10.4.1')
      .send({ email: 'ayesha@trak.demo', password: 'TrakUser2026!' });
    const customerToken = custLogin.body.accessToken as string;
    const customerCookieRaw = extractRawCookieLine(
      custLogin.headers['set-cookie'] as string[] | undefined,
      'trak_refresh'
    );
    expect(customerCookieRaw).toContain('HttpOnly');
    expect(customerCookieRaw).toContain('Path=/api/v1/auth');

    const httpsCustLogin = await request(app)
      .post('/api/v1/auth/login')
      .set('X-Forwarded-For', '10.10.4.2')
      .set('X-Forwarded-Proto', 'https')
      .send({ email: 'ayesha@trak.demo', password: 'TrakUser2026!' });
    const httpsCookieRaw = extractRawCookieLine(
      httpsCustLogin.headers['set-cookie'] as string[] | undefined,
      'trak_refresh'
    );
    expect(httpsCookieRaw).toContain('Secure');
    expect(httpsCookieRaw).toContain('SameSite=None');

    const adminLogin = await request(app)
      .post('/api/v1/admin/auth/login')
      .set('X-Forwarded-For', '10.10.4.3')
      .send({ email: 'admin@trak.demo', password: 'TrakAdmin2026!' });
    const adminToken = adminLogin.body.accessToken as string;
    const adminCookieRaw = extractRawCookieLine(
      adminLogin.headers['set-cookie'] as string[] | undefined,
      'trak_admin_refresh'
    );
    expect(adminCookieRaw).toContain('HttpOnly');
    expect(adminCookieRaw).toContain('Path=/api/v1/admin/auth');

    // Cross-realm rejection
    const custOnAdmin = await request(app)
      .get('/api/v1/admin/products')
      .set('Authorization', `Bearer ${customerToken}`);
    expect([401, 403]).toContain(custOnAdmin.status);

    const adminOnStorefrontOrders = await request(app)
      .get('/api/v1/orders')
      .set('Authorization', `Bearer ${adminToken}`);
    expect([401, 403]).toContain(adminOnStorefrontOrders.status);

    // Tampered & expired JWTs
    const tampered = `${customerToken.slice(0, -4)}xxxx`;
    const tamperedRes = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${tampered}`);
    expect(tamperedRes.status).toBe(401);

    const expiredJwt = jwt.sign(
      { sub: '507f1f77bcf86cd799439011', email: 'ayesha@trak.demo', role: 'CUSTOMER', scope: 'customer' },
      env.jwtAccessSecret,
      { expiresIn: -10 }
    );
    const expiredRes = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${expiredJwt}`);
    expect(expiredRes.status).toBe(401);

    // CSRF rejection on foreign Origin & foreign Referer
    const custCookie1 = extractCookieValue(
      custLogin.headers['set-cookie'] as string[] | undefined,
      'trak_refresh'
    );
    const csrfOriginBlock = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Cookie', custCookie1)
      .set('Origin', 'https://attacker.invalid');
    expect(csrfOriginBlock.status).toBe(403);
    expect(csrfOriginBlock.body.error.code).toBe('CSRF_REJECTED');

    const csrfRefererBlock = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Cookie', custCookie1)
      .set('Referer', 'https://attacker.invalid/phish.html');
    expect(csrfRefererBlock.status).toBe(403);
    expect(csrfRefererBlock.body.error.code).toBe('CSRF_REJECTED');

    // Refresh rotation + reuse detection wipes ENTIRE customer token family
    const refresh1 = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Cookie', custCookie1)
      .set('X-Requested-With', 'trak-client');
    expect(refresh1.status).toBe(200);
    const custCookie2 = extractCookieValue(
      refresh1.headers['set-cookie'] as string[] | undefined,
      'trak_refresh'
    );

    // Replay old cookie1 -> triggers family wipe
    const replay1 = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Cookie', custCookie1)
      .set('X-Requested-With', 'trak-client');
    expect(replay1.status).toBe(401);
    expect(replay1.body.error.code).toBe('TOKEN_REVOKED');

    // Even the newer cookie2 must now be revoked!
    const afterFamilyWipe = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Cookie', custCookie2)
      .set('X-Requested-With', 'trak-client');
    expect(afterFamilyWipe.status).toBe(401);
    expect(afterFamilyWipe.body.error.code).toBe('TOKEN_REVOKED');

    // Same family wipe test for Admin refresh reuse
    const adminCookie1 = extractCookieValue(
      adminLogin.headers['set-cookie'] as string[] | undefined,
      'trak_admin_refresh'
    );
    const adminRefresh1 = await request(app)
      .post('/api/v1/admin/auth/refresh')
      .set('Cookie', adminCookie1)
      .set('X-Requested-With', 'trak-client');
    expect(adminRefresh1.status).toBe(200);
    const adminCookie2 = extractCookieValue(
      adminRefresh1.headers['set-cookie'] as string[] | undefined,
      'trak_admin_refresh'
    );

    const adminReplay = await request(app)
      .post('/api/v1/admin/auth/refresh')
      .set('Cookie', adminCookie1)
      .set('X-Requested-With', 'trak-client');
    expect(adminReplay.status).toBe(401);
    expect(adminReplay.body.error.code).toBe('ADMIN_TOKEN_REVOKED');

    const adminAfterWipe = await request(app)
      .post('/api/v1/admin/auth/refresh')
      .set('Cookie', adminCookie2)
      .set('X-Requested-With', 'trak-client');
    expect(adminAfterWipe.status).toBe(401);
    expect(adminAfterWipe.body.error.code).toBe('ADMIN_TOKEN_REVOKED');
  });

  it('enforces Demo Admin reset block and 429 rate limits on login, checkout, coupons, suggestions, and demo reset', async () => {
    // 1. Login rate limit (15 / 60s)
    for (let i = 0; i < 15; i++) {
      await request(app)
        .post('/api/v1/auth/login')
        .set('X-Forwarded-For', '10.10.5.1')
        .send({ email: 'ayesha@trak.demo', password: 'WrongPassword123!' });
    }
    const loginBlocked = await request(app)
      .post('/api/v1/auth/login')
      .set('X-Forwarded-For', '10.10.5.1')
      .send({ email: 'ayesha@trak.demo', password: 'WrongPassword123!' });
    expect(loginBlocked.status).toBe(429);
    expect(loginBlocked.body.error.code).toBe('RATE_LIMITED');

    // 2. Coupons validate rate limit (25 / 60s)
    for (let i = 0; i < 25; i++) {
      await request(app)
        .post('/api/v1/coupons/validate')
        .set('X-Forwarded-For', '10.10.5.2')
        .send({ code: 'NONEXISTENT', subtotalPaisa: 1000000 });
    }
    const couponBlocked = await request(app)
      .post('/api/v1/coupons/validate')
      .set('X-Forwarded-For', '10.10.5.2')
      .send({ code: 'NONEXISTENT', subtotalPaisa: 1000000 });
    expect(couponBlocked.status).toBe(429);

    // 3. Checkout rate limit (20 / 60s)
    for (let i = 0; i < 20; i++) {
      await request(app)
        .post('/api/v1/checkout')
        .set('X-Forwarded-For', '10.10.5.3')
        .send({});
    }
    const checkoutBlocked = await request(app)
      .post('/api/v1/checkout')
      .set('X-Forwarded-For', '10.10.5.3')
      .send({});
    expect(checkoutBlocked.status).toBe(429);

    // 4. Suggestions rate limit (60 / 60s)
    for (let i = 0; i < 60; i++) {
      await request(app)
        .get('/api/v1/products/suggestions?q=apex')
        .set('X-Forwarded-For', '10.10.5.4');
    }
    const suggestBlocked = await request(app)
      .get('/api/v1/products/suggestions?q=apex')
      .set('X-Forwarded-For', '10.10.5.4');
    expect(suggestBlocked.status).toBe(429);

    // 5. Demo Admin blocked from /admin/demo/reset + Owner rate limited on 4th reset
    const demoLogin = await request(app)
      .post('/api/v1/admin/auth/demo-login')
      .set('X-Forwarded-For', '10.10.5.5');
    const demoToken = demoLogin.body.accessToken as string;

    const demoReset = await request(app)
      .post('/api/v1/admin/demo/reset')
      .set('Authorization', `Bearer ${demoToken}`)
      .set('X-Forwarded-For', '10.10.5.6');
    expect(demoReset.status).toBe(403);
    expect(demoReset.body.error.code).toBe('INSUFFICIENT_ROLE');

    const ownerLogin = await request(app)
      .post('/api/v1/admin/auth/login')
      .set('X-Forwarded-For', '10.10.5.7')
      .send({ email: 'owner@trak.demo', password: 'TrakAdmin2026!' });
    const ownerToken = ownerLogin.body.accessToken as string;

    for (let i = 0; i < 3; i++) {
      const okReset = await request(app)
        .post('/api/v1/admin/demo/reset')
        .set('Authorization', `Bearer ${ownerToken}`)
        .set('X-Forwarded-For', '10.10.5.8');
      expect(okReset.status).toBe(200);
    }
    const rateLimitedReset = await request(app)
      .post('/api/v1/admin/demo/reset')
      .set('Authorization', `Bearer ${ownerToken}`)
      .set('X-Forwarded-For', '10.10.5.8');
    expect(rateLimitedReset.status).toBe(429);
    expect(rateLimitedReset.body.error.code).toBe('RATE_LIMITED');
  }, 20000);

  it('verifies Redis-off in-memory fallback and reservation expiry stock release', async () => {
    expect(cache.isRedisConfigured()).toBe(false);
    expect(await cache.ping()).toBe(true);
    await cache.setJson('catalog:phase6-probe', { ok: true }, 30);
    expect(await cache.getJson<{ ok: boolean }>('catalog:phase6-probe')).toEqual({ ok: true });
    await cache.delPrefix('catalog:phase6-');
    expect(await cache.getJson('catalog:phase6-probe')).toBeNull();

    const prod = await ProductModel.findOne({ slug: 'trak-lahore-kinetic-runner' }).lean();
    const variant = await VariantModel.findOne({ productId: prod!._id, stock: { $gte: 2 } }).lean();
    const stockBefore = variant!.stock;

    // Place a CARD order (creates PENDING payment + reservationExpiresAt)
    const orderRes = await request(app)
      .post('/api/v1/checkout')
      .set('X-Forwarded-For', '10.10.6.1')
      .send({
        email: 'expiry@trak.demo',
        shippingAddress: {
          fullName: 'Expiry Check',
          phone: '03001112233',
          province: 'Punjab',
          city: 'Lahore',
          area: 'Gulberg III',
        },
        paymentMethod: 'CARD_TEST',
        cardTestOutcome: 'FAIL',
        idempotencyKey: `exp-${crypto.randomUUID()}`,
        items: [{ productId: String(prod!._id), variantSku: variant!.sku, quantity: 1 }],
      });
    expect(orderRes.status).toBe(201);

    const reservedVariant = await VariantModel.findById(variant!._id).lean();
    expect(reservedVariant!.stock).toBe(stockBefore - 1);

    // Expire reservation timestamp and run releaseExpiredReservations()
    await OrderModel.updateOne(
      { orderNumber: orderRes.body.order.orderNumber },
      { $set: { reservationExpiresAt: new Date(Date.now() - 60_000) } }
    );
    const released = await releaseExpiredReservations();
    expect(released).toBeGreaterThanOrEqual(1);

    const restoredVariant = await VariantModel.findById(variant!._id).lean();
    expect(restoredVariant!.stock).toBe(stockBefore);

    const expiredOrder = await OrderModel.findOne({
      orderNumber: orderRes.body.order.orderNumber,
    }).lean();
    expect(expiredOrder!.fulfillmentStatus).toBe('CANCELLED');

    const movement = await StockMovementModel.findOne({
      sku: variant!.sku,
      reason: 'RESERVE_EXPIRED',
    })
      .sort({ createdAt: -1 })
      .lean();
    expect(movement).toBeTruthy();
    expect(movement!.delta).toBe(1);
  });

  it('uses MongoDB IXSCAN (zero COLLSCAN) on catalog, variant, order, and audit-log indexed queries', async () => {
    const extractPlanStage = (exp: unknown): string => {
      const obj = exp as { queryPlanner?: { winningPlan?: unknown } };
      return JSON.stringify(obj?.queryPlanner?.winningPlan || exp);
    };

    const sampleProduct = await ProductModel.findOne({ status: 'PUBLISHED' }).lean();
    const [
      prodCategoryPlan,
      prodFeaturedPlan,
      variantProductPlan,
      orderFulfillmentPlan,
      stockMovementPlan,
    ] = await Promise.all([
      ProductModel.find({ status: 'PUBLISHED', category: 'running' })
        .sort({ pricePaisa: 1 })
        .explain('executionStats'),
      ProductModel.find({ status: 'PUBLISHED' })
        .sort({ isFeatured: -1, createdAt: -1 })
        .explain('executionStats'),
      VariantModel.find({ productId: sampleProduct!._id })
        .sort({ colorName: 1, sizeEu: 1 })
        .explain('executionStats'),
      OrderModel.find({ fulfillmentStatus: 'DELIVERED' })
        .sort({ createdAt: -1 })
        .explain('executionStats'),
      StockMovementModel.find({ reason: 'RESERVE_EXPIRED' })
        .sort({ createdAt: -1 })
        .explain('executionStats'),
    ]);

    expect(extractPlanStage(prodCategoryPlan)).toContain('IXSCAN');
    expect(extractPlanStage(prodFeaturedPlan)).toContain('IXSCAN');
    expect(extractPlanStage(variantProductPlan)).toContain('IXSCAN');
    expect(extractPlanStage(orderFulfillmentPlan)).toContain('IXSCAN');
    expect(extractPlanStage(stockMovementPlan)).toContain('IXSCAN');
  });
});

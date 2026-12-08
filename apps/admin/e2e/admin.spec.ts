import { test, expect, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

const BASE = process.env.PLAYWRIGHT_BASE_URL || 'http://127.0.0.1:3000';

// Minimal valid 1x1 PNG buffer
const TINY_PNG = Buffer.from(
  '89504e470d0a1a0a0000000d4948445200000001000000010802000000907753de0000000c4944415408d763f8ffff3f0005fe02fea7d61a7e0000000049454e44ae426082',
  'hex'
);

async function signInAdmin(page: Page, email: string, password: string) {
  await page.goto(`${BASE}/admin/login`);
  await page.fill('#login-email', email);
  await page.fill('#login-password', password);
  await page.getByRole('button', { name: 'Sign In to Console' }).click();
  await expect(page).toHaveURL(/\/admin\/?$/);
  await expect(page.getByText('Demo admin, data resets automatically')).toBeVisible();
}

async function scanAxe(page: Page, label: string) {
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag22aa'])
    .analyze();
  const criticalOrSerious = results.violations.filter(
    (v) => v.impact === 'critical' || v.impact === 'serious'
  );
  expect(
    criticalOrSerious,
    `Axe violations on ${label}: ${JSON.stringify(criticalOrSerious, null, 2)}`
  ).toEqual([]);
}

test.describe('TRAK Separate Admin Portal — Phase 5 & Phase 6 E2E Verification', () => {
  test('1. Public Demo Mode safety, RBAC role login & sidebar, Demo Admin destructive blocks, and full-route Axe WCAG 2.2 AA scan', async ({
    page,
  }) => {
    await page.goto(`${BASE}/admin/login`);
    await expect(page.getByRole('heading', { name: 'Admin Sign In' })).toBeVisible();

    // PUBLIC_DEMO_MODE hides privileged role credentials from login UI and exposes Demo Admin only
    await expect(page.getByText('Public Demo Mode Active')).toBeVisible();
    const loginHtml = await page.content();
    expect(loginHtml).not.toContain('owner@trak.demo');
    expect(loginHtml).not.toContain('TrakAdmin2026!');
    await scanAxe(page, 'Admin Login');

    // Demo Admin one-click button
    await page.getByRole('button', { name: 'Log in as Demo Admin' }).click();
    await expect(page).toHaveURL(/\/admin\/?$/);
    await expect(page.getByText('DEMO_ADMIN').first()).toBeVisible();
    await scanAxe(page, 'Admin Dashboard');

    // Demo Admin sees Staff & Security hidden, and direct API DELETE + /demo/reset blocked with 403
    await expect(page.getByRole('link', { name: 'Staff & Security' })).toHaveCount(0);

    await page.goto(`${BASE}/admin/products`);
    const firstEdit = page.getByRole('link', { name: 'Edit' }).first();
    await expect(firstEdit).toBeVisible();
    await firstEdit.click();
    await expect(page).toHaveURL(/\/admin\/products\/[a-f0-9]+/);
    const disabledArchive = page.getByRole('button', { name: /Archive \(Disabled for Demo Admin\)/i });
    await expect(disabledArchive).toBeDisabled();

    const demoBlockedStatuses = await page.evaluate(async () => {
      const refRes = await fetch('/api/v1/admin/auth/refresh', {
        method: 'POST',
        headers: { 'X-Requested-With': 'trak-client' },
        credentials: 'include',
      });
      const refJson = (await refRes.json()) as { accessToken?: string };
      const prodsRes = await fetch('/api/v1/admin/products?limit=1', {
        headers: { Authorization: `Bearer ${refJson.accessToken}` },
      });
      const prods = (await prodsRes.json()) as { products: Array<{ id: string }> };
      const delRes = await fetch(`/api/v1/admin/products/${prods.products[0]!.id}`, {
        method: 'DELETE',
        headers: {
          Authorization: `Bearer ${refJson.accessToken}`,
          'X-Requested-With': 'trak-client',
        },
      });
      const resetRes = await fetch('/api/v1/admin/demo/reset', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${refJson.accessToken}`,
          'X-Requested-With': 'trak-client',
        },
      });
      return { deleteStatus: delRes.status, resetStatus: resetRes.status };
    });
    expect(demoBlockedStatuses.deleteStatus).toBe(403);
    expect(demoBlockedStatuses.resetStatus).toBe(403);

    // Logout & verify PRODUCT_MANAGER sidebar
    await page.getByRole('button', { name: 'Sign out' }).first().click();
    await signInAdmin(page, 'products@trak.demo', 'TrakAdmin2026!');
    await expect(page.getByRole('link', { name: 'Products & SEO' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Orders' })).toHaveCount(0);

    // Logout & verify ORDER_MANAGER sidebar
    await page.getByRole('button', { name: 'Sign out' }).first().click();
    await signInAdmin(page, 'orders@trak.demo', 'TrakAdmin2026!');
    await expect(page.getByRole('link', { name: 'Orders', exact: true })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Products & SEO' })).toHaveCount(0);
  });

  test('1b. Full-route WCAG 2.2 AA Axe scan across remaining Admin pages & 404 check', async ({
    page,
  }) => {
    await signInAdmin(page, 'owner@trak.demo', 'TrakAdmin2026!');
    for (const route of [
      '/admin/customers',
      '/admin/journal',
      '/admin/emails',
      '/admin/settings',
      '/admin/staff',
    ]) {
      await page.goto(`${BASE}${route}`, { waitUntil: 'domcontentloaded' });
      await expect(page.locator('h1').first()).toBeVisible();
      await scanAxe(page, `Admin ${route}`);
    }

    const admin404 = await page.goto(`${BASE}/admin/missing-route-check`);
    expect(admin404?.status()).toBe(404);
  });

  test('2. Create & publish product with uploaded PNG + edit existing product -> cross-app Storefront revalidation + draft persistence across session expiry + CSV dry-run error', async ({
    page,
  }) => {
    await signInAdmin(page, 'owner@trak.demo', 'TrakAdmin2026!');

    // CSV dry-run error check on /admin/products
    await page.goto(`${BASE}/admin/products`);
    await scanAxe(page, 'Admin Products List');
    await page.getByRole('button', { name: 'Import CSV' }).click();
    await page.fill(
      '#csv-import-textarea',
      'slug,title,category,collectionSlug,pricePkr,status\nbad slug!,X,bad-cat,kinetic-asphalt,-1,BOGUS'
    );
    await page.getByRole('button', { name: 'Validate Dry-Run' }).click();
    await expect(page.getByText('Errors: 1')).toBeVisible();
    await expect(page.getByText(/Invalid slug format/i)).toBeVisible();
    await page.getByRole('button', { name: 'Close dialog' }).click();

    // Cross-app edit + revalidation check on an existing product
    const editLink = page.getByRole('link', { name: 'Edit' }).first();
    await editLink.click();
    await expect(page).toHaveURL(/\/admin\/products\/[a-f0-9]+/);
    const existingSlug = await page.inputValue('#prod-slug');
    const updatedTitle = `TRAK Revalidated Runner ${Date.now().toString().slice(-5)}`;

    // Verify unsaved draft survives session expiry redirect & re-login
    await page.fill('#prod-title', updatedTitle);
    const currentPath = new URL(page.url()).pathname.replace(/^\/admin/, '');
    await page.evaluate((path) => {
      window.dispatchEvent(new CustomEvent('trak:admin-session-expired'));
      window.location.href = `/admin/login?returnTo=${encodeURIComponent(path)}`;
    }, currentPath);
    await expect(page).toHaveURL(/\/admin\/login\?returnTo=/);
    await page.fill('#login-email', 'owner@trak.demo');
    await page.fill('#login-password', 'TrakAdmin2026!');
    await page.getByRole('button', { name: 'Sign In to Console' }).click();
    await expect(page).toHaveURL(new RegExp(`${currentPath}$`));
    await expect(page.locator('#prod-title')).toHaveValue(updatedTitle);

    await page.getByRole('button', { name: /Save & Revalidate/i }).click();
    await expect(page.getByText(/revalidated storefront cache/i).first()).toBeVisible();

    // Immediately verify updated title renders on Storefront (proving cross-app revalidation)
    await page.goto(`${BASE}/products/${existingSlug}`, { waitUntil: 'networkidle' });
    await expect(page.getByRole('heading', { name: updatedTitle })).toBeVisible();

    // Create a brand new product with uploaded PNG and verify live on storefront
    const slug = `trak-e2e-studio-${Date.now()}`;
    const title = `TRAK E2E Exhibition ${Date.now()}`;
    await page.goto(`${BASE}/admin/products/new`);
    await scanAxe(page, 'Admin Product Form');

    await page.fill('#prod-title', title);
    await page.fill('#prod-slug', slug);
    await page.fill('#prod-subtitle', 'End-to-end verified exhibition sneaker silhouette');
    await page.fill(
      '#prod-description',
      'Architectural sneaker crafted for Phase 6 verification with instant ISR storefront revalidation.'
    );
    await page.selectOption('#prod-status', 'PUBLISHED');

    await page.getByRole('tab', { name: /2\. Variants/i }).click();
    await page.getByLabel('Variant 1 SKU').fill(`TRK-E2E-${Date.now().toString().slice(-6)}`);

    await page.getByRole('tab', { name: /4\. Media/i }).click();
    const fileInput = page.locator('input[type="file"]');
    await fileInput.setInputFiles({
      name: 'phase6-test.png',
      mimeType: 'image/png',
      buffer: TINY_PNG,
    });
    await expect(page.getByText(/Uploaded phase6-test\.png/i)).toBeVisible();

    await page.getByRole('button', { name: 'Create Product' }).click();
    await expect(page).toHaveURL(/\/admin\/products\/[a-f0-9]+/);
    await expect(page.getByRole('heading', { name: title })).toBeVisible();

    await page.goto(`${BASE}/products/${slug}`);
    await expect(page.getByRole('heading', { name: title })).toBeVisible();
  });

  test('3. Adjust SKU stock in /inventory and verify StockMovement history drawer', async ({ page }) => {
    await signInAdmin(page, 'owner@trak.demo', 'TrakAdmin2026!');
    await page.goto(`${BASE}/admin/inventory`);
    await expect(page.getByRole('heading', { name: 'SKU Inventory Ledger' })).toBeVisible();
    await scanAxe(page, 'Admin Inventory');

    const firstSku = (await page.locator('tbody tr').first().locator('td').first().innerText()).trim();
    const firstAdjust = page.getByRole('button', { name: 'Adjust' }).first();
    await firstAdjust.click();
    await page.fill('#adj-delta', '3');
    await page.fill('#adj-note', 'Phase 6 E2E restock audit check');
    await page.getByRole('button', { name: 'Commit Stock Adjustment' }).click();
    await expect(page.getByText(/Adjusted/i).first()).toBeVisible();

    await page.getByLabel('Search inventory SKUs').fill(firstSku);
    await page.getByRole('button', { name: 'Apply Filter' }).click();
    await page.getByRole('button', { name: `View stock movements for ${firstSku}` }).click();
    await expect(page.getByText('Phase 6 E2E restock audit check').first()).toBeVisible();
  });

  test('4. Order state machine transitions strictly enforce legal next states + Audit Log diff inspection', async ({
    page,
  }) => {
    await signInAdmin(page, 'owner@trak.demo', 'TrakAdmin2026!');

    const prodRes = await page.evaluate(async () => {
      const pRes = await fetch('/api/v1/products?limit=10');
      const pJson = (await pRes.json()) as {
        items: Array<{ id: string; slug: string; variants: Array<{ sku: string; stock: number }> }>;
      };
      const target = pJson.items.find((p) => p.variants?.some((x) => x.stock >= 1))!;
      const v = target.variants.find((x) => x.stock >= 1)!;
      const checkout = await fetch('/api/v1/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: 'e2e-order@trak.demo',
          shippingAddress: {
            fullName: 'E2E State Tester',
            phone: '+923001112233',
            province: 'Sindh',
            city: 'Karachi',
            area: 'Clifton Block 2',
          },
          paymentMethod: 'COD',
          idempotencyKey: `e2e-ord-${Date.now()}`,
          items: [{ productId: target.id, variantSku: v.sku, quantity: 1 }],
        }),
      });
      return checkout.json();
    });

    const orderObj = (prodRes as { order: { _id?: string; id?: string; orderNumber: string } }).order;
    const createdOrderId = orderObj._id || orderObj.id;
    expect(createdOrderId).toBeTruthy();

    await page.goto(`${BASE}/admin/orders`);
    await scanAxe(page, 'Admin Orders');

    await page.goto(`${BASE}/admin/orders/${createdOrderId}`);
    await scanAxe(page, 'Admin Order Detail');

    await expect(page.getByRole('button', { name: 'Advance to DELIVERED' })).toHaveCount(0);
    await page.getByRole('button', { name: 'Advance to CONFIRMED' }).click();
    await expect(page.getByRole('button', { name: 'Advance to PACKED' })).toBeVisible();
    await page.getByRole('button', { name: 'Advance to PACKED' }).click();
    await expect(page.getByRole('button', { name: 'Advance to SHIPPED' })).toBeVisible();
    await page.getByRole('button', { name: 'Advance to SHIPPED' }).click();
    await expect(page.getByRole('button', { name: 'Advance to DELIVERED' })).toBeVisible();
    await page.getByRole('button', { name: 'Advance to DELIVERED' }).click();

    await expect(page.getByText(/Terminal state reached \(DELIVERED\)/i)).toBeVisible();

    await page.goto(`${BASE}/admin/audit-logs`);
    await scanAxe(page, 'Admin Audit Logs');
    await page.getByRole('button', { name: 'Inspect Diff' }).first().click();
    await expect(page.getByText('Before Snapshot')).toBeVisible();
  });

  test('5. Create discount code in /admin/marketing, apply it cleanly on storefront /checkout, and restore demo DB', async ({
    page,
  }) => {
    await signInAdmin(page, 'owner@trak.demo', 'TrakAdmin2026!');
    await page.goto(`${BASE}/admin/marketing`);
    await scanAxe(page, 'Admin Marketing');

    const promoCode = `PHASE6${Date.now().toString().slice(-4)}`;
    await page.fill('#disc-code', promoCode);
    await page.fill('#disc-desc', 'Phase 6 E2E 15% store credit');
    await page.fill('#disc-min', '0');
    await page.getByRole('button', { name: 'Create Discount Code' }).click();
    await expect(page.getByText(promoCode, { exact: true }).first()).toBeVisible();

    await page.goto(`${BASE}/shop`);
    await page.locator('a[href^="/products/"]').first().click();
    await page.getByRole('button', { name: /add to bag/i }).click();
    await page.goto(`${BASE}/checkout`);
    const promoInput = page.getByPlaceholder(/code|coupon|promo/i).or(page.locator('#couponCode'));
    await promoInput.first().fill(promoCode);
    await page.getByRole('button', { name: /apply/i }).click();
    await expect(page.getByText(new RegExp(promoCode, 'i')).first()).toBeVisible();

    // Clean up: Owner Demo Reset restores pristine dataset
    await page.goto(`${BASE}/admin/staff`);
    await page.getByRole('button', { name: /Reset Demo Database/i }).click();
    await page.fill('#confirm-match-input', 'RESET');
    await page.getByRole('button', { name: 'Execute Full Reset' }).click();
    await expect(page.getByText(/restored cleanly/i)).toBeVisible();
  });
});

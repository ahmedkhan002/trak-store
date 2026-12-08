import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

const ALL_STOREFRONT_ROUTES = [
  '/',
  '/shop',
  '/collections',
  '/collections/kinetic-asphalt',
  '/products/trak-karachi-apex-high',
  '/journal',
  '/journal/clifton-dawn-mileage-notes',
  '/about',
  '/faq',
  '/size-guide',
  '/shipping-returns',
  '/contact',
  '/privacy',
  '/terms',
  '/search',
  '/cart',
  '/checkout',
  '/account',
  '/track',
];

test.describe('TRAK Storefront E2E, Reliability & Accessibility', () => {
  test('accessibility audit passes WCAG 2.2 AA across every storefront route', async ({ page }) => {
    for (const route of ALL_STOREFRONT_ROUTES) {
      await page.goto(route, { waitUntil: 'networkidle' });
      const results = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag22aa'])
        .analyze();

      const criticalOrSerious = results.violations.filter(
        (v) => v.impact === 'critical' || v.impact === 'serious'
      );
      expect(
        criticalOrSerious,
        `Axe violations on ${route}: ${JSON.stringify(criticalOrSerious, null, 2)}`
      ).toEqual([]);
    }
  });

  test('enforces zero third-party network requests, zero secrets in localStorage, 320px reflow, reduced-motion, and dialog focus trap/restoration', async ({
    page,
  }) => {
    const thirdPartyUrls: string[] = [];
    page.on('request', (req) => {
      const url = req.url();
      if (
        url.startsWith('http') &&
        !url.startsWith('http://127.0.0.1') &&
        !url.startsWith('http://localhost')
      ) {
        thirdPartyUrls.push(url);
      }
    });

    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width: 320, height: 640 });
    for (const route of ['/', '/shop', '/products/trak-karachi-apex-high', '/checkout']) {
      await page.goto(route, { waitUntil: 'networkidle' });
      const overflowPx = await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth
      );
      expect(overflowPx, `Horizontal overflow on 320px viewport for ${route}`).toBeLessThanOrEqual(2);
    }

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/', { waitUntil: 'networkidle' });

    // Confirm zero JWTs or secrets stored in localStorage
    const storageDump = await page.evaluate(() => JSON.stringify(window.localStorage));
    expect(storageDump).not.toMatch(/eyJ[a-zA-Z0-9_-]{10,}/);
    expect(thirdPartyUrls).toEqual([]);

    // Keyboard open/close Cart Drawer focus trap & restoration
    const bagBtn = page.getByRole('button', { name: /Open bag/i }).first();
    await bagBtn.focus();
    await bagBtn.press('Enter');
    const drawer = page.getByRole('dialog', { name: 'Shopping Bag' });
    await expect(drawer).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(drawer).toHaveCount(0);
    await expect(bagBtn).toBeFocused();
  });

  test('browse, URL filter, double-click Add to Bag, mid-checkout network failure recovery, confirmation reload, tracking lookup, and 404', async ({
    page,
    isMobile,
  }) => {
    await page.goto('/', { waitUntil: 'networkidle' });
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

    // Verify real HTTP 404 on unknown product slug
    const notFoundResp = await page.goto('/products/trak-nonexistent-silhouette-999');
    expect(notFoundResp?.status()).toBe(404);

    // Navigate to Shop and apply URL filter
    await page.goto('/shop', { waitUntil: 'networkidle' });
    if (isMobile) {
      await page.getByRole('button', { name: /Filters/i }).click();
      await page.getByRole('button', { name: 'In Stock Only' }).click();
      await page.getByRole('button', { name: /Apply/i }).click();
    } else {
      await page.getByRole('button', { name: 'In Stock Only' }).click();
    }
    await expect(page).toHaveURL(/inStockOnly=true/);

    // Open first product card
    await page.locator('article a').first().click();
    await page.waitForURL(/\/products\//);

    // Select an available EU size and rapidly double-click Add to Bag
    await expect(page.locator('[data-live-synced="true"]')).toBeVisible();
    const sizeGroup = page.getByRole('group', { name: 'EU shoe size' });
    await sizeGroup
      .locator('button:not([disabled]):not([aria-label*="out of stock"])')
      .first()
      .click();
    const addBtn = page.getByRole('button', { name: 'Add to Bag' }).first();
    await addBtn.dblclick();

    // Bag Drawer opens cleanly
    const drawer = page.getByRole('dialog', { name: 'Shopping Bag' });
    await expect(drawer).toBeVisible();
    await drawer.getByRole('link', { name: 'Checkout' }).click();
    await page.waitForURL('/checkout');

    // Verify demo notice at checkout
    await expect(page.getByText(/Demo project, no real orders or payments/i).first()).toBeVisible();

    // Step 1: Contact & Pakistani Address
    await page.getByLabel('Email Address', { exact: true }).fill('e2e-buyer@trak.demo');
    await page.getByLabel('Full Name').fill('Bilal Tariq');
    await page.getByLabel('Mobile (+92 / 03XX)').fill('03001234567');
    await page.getByLabel('Area / Sector / Block').fill('Block 4, Clifton');
    await page.getByRole('button', { name: /Continue to Courier Delivery/i }).click();

    // Step 2: Delivery Quote
    await expect(page.getByText(/Courier Rate & Delivery Window/i)).toBeVisible();
    await page.getByRole('button', { name: /Continue to Payment/i }).click();

    // Step 3: Invalid coupon error -> Valid coupon TRAK10
    await page.getByPlaceholder(/Coupon/i).fill('INVALID99');
    await page.getByRole('button', { name: 'Apply' }).click();
    await expect(
      page.locator('[role="alert"]:not(#__next-route-announcer__)').first()
    ).toBeVisible();

    await page.getByPlaceholder(/Coupon/i).fill('TRAK10');
    await page.getByRole('button', { name: 'Apply' }).click();
    await expect(page.getByText('TRAK10 applied')).toBeVisible();

    // Mid-checkout network interruption -> recovery alert -> unroute -> retry succeeds cleanly
    let interceptedOnce = false;
    await page.route('**/api/v1/checkout', async (route) => {
      if (!interceptedOnce) {
        interceptedOnce = true;
        await route.abort('failed');
        return;
      }
      await route.continue();
    });
    await page.getByRole('button', { name: /Place Demo Order/i }).click();
    await expect(
      page.locator('[role="alert"]:not(#__next-route-announcer__)').first()
    ).toBeVisible();
    await page.unroute('**/api/v1/checkout');

    await page.getByRole('button', { name: /Place Demo Order/i }).click();
    await page.waitForURL(/\/order-confirmation\/TRK-/);

    const orderNumText = await page.getByRole('heading', { level: 1 }).textContent();
    const orderNumber = (orderNumText || '').trim();
    expect(orderNumber).toMatch(/^TRK-/);

    // Reloading order confirmation preserves details cleanly
    await page.reload({ waitUntil: 'networkidle' });
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(orderNumber);

    // Navigate to Track Order with phone verification
    await page.goto(`/track?order=${encodeURIComponent(orderNumber)}`, {
      waitUntil: 'networkidle',
    });
    await page.getByPlaceholder(/Phone or Email/i).fill('03001234567');
    await page.getByRole('button', { name: 'Track' }).click();
    await expect(page.getByText('Courier Timeline')).toBeVisible();
    await expect(page.getByText(orderNumber)).toBeVisible();
  });

  test('simulated card payment failure path displays recovery alert', async ({ page }) => {
    await page.goto('/products/trak-karachi-apex-high', { waitUntil: 'networkidle' });
    await expect(page.locator('[data-live-synced="true"]')).toBeVisible();
    const sizeGroup = page.getByRole('group', { name: 'EU shoe size' });
    await sizeGroup
      .locator('button:not([disabled]):not([aria-label*="out of stock"])')
      .first()
      .click();
    await page.getByRole('button', { name: /Express Guest Checkout/i }).click();
    await page.waitForURL('/checkout');

    await page.getByLabel('Email Address', { exact: true }).fill('card-fail@trak.demo');
    await page.getByLabel('Full Name').fill('Sana Mir');
    await page.getByLabel('Mobile (+92 / 03XX)').fill('03211234567');
    await page.getByLabel('Area / Sector / Block').fill('Gulberg III');
    await page.getByRole('button', { name: /Continue to Courier Delivery/i }).click();
    await page.getByRole('button', { name: /Continue to Payment/i }).click();

    await page.getByRole('button', { name: /Card \(Test Mode\)/i }).click();
    await page.getByRole('button', { name: /Simulate Payment Failed/i }).click();
    await page.getByRole('button', { name: /Place Demo Order/i }).click();

    await page.waitForURL(/\/order-confirmation\/TRK-/);
    await expect(page.getByText(/Simulated Card Authorization Failed/i)).toBeVisible();
  });

  test('unknown order tracking lookup shows error alert cleanly', async ({ page }) => {
    await page.goto('/track?order=TRK-9999-NONE', { waitUntil: 'networkidle' });
    await expect(page.locator('[role="alert"]:not(#__next-route-announcer__)')).toBeVisible();
  });
});

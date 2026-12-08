# TRAK Storefront & Admin — Performance, Caching & Benchmark Report

## 1. Rendering & Tag-Based ISR Strategy

| Route | Strategy | Rationale |
| :--- | :--- | :--- |
| `/` | SSR + ISR (`revalidate = 30`, tags: `cms`, `products`, `collections`) | Immediate HTML paint for LCP hero while reflecting catalog/CMS updates within 30s or instant revalidation. |
| `/shop`, `/collections`, `/collections/[slug]` | Server-fetched Catalog (`force-cache`, `revalidate = 45`, tags: `products`, `shop-catalog`, `collections`) + URL-synced Client Filters | Eliminated `force-dynamic` latency and removed outer `<Suspense>` fallback wrapper so all 12 initial product cards render in HTML with zero footer layout shift (`CLS = 0`). |
| `/products/[slug]` | Dynamic SSR + ISR (`revalidate = 30`, tag: `product-<slug>`) | Live variant stock accuracy and product JSON-LD on every silhouette view, plus non-blocking live stock sync on client mount. |
| `/journal`, `/journal/[slug]`, `/faq` | ISR (`revalidate = 60`, tag: `cms`) | Static-like speed for editorial essays and FAQ schema. |
| `/about`, `/size-guide`, `/shipping-returns`, `/privacy`, `/terms` | Static Generation (SSG) | Zero-backend-latency reference pages. |
| `/cart`, `/checkout`, `/account`, `/track`, `/order-confirmation/[orderNumber]` | Client-Side (`noindex`) | Private/session-dependent flows backed by Express `/api/v1`. |
| `/admin/*` | Separate Next.js Production App (`/admin`, `basePath`) | Data-dense operational interface with lazy-loaded lightweight inline SVG chart primitives and zero decorative animation libraries. |

## 2. JavaScript Bundle & Motion Discipline

- **Deferred Modals & Overlays**:
  - `GlobalOverlays` (`apps/storefront/src/components/GlobalOverlays.tsx`) dynamically imports `CartDrawer` and `SearchModal` via `next/dynamic(..., { ssr: false })` only when `isCartOpen` or `isSearchOpen` is active, removing drawer/dialog hydration from initial storefront route loads.
  - `QuickViewDialog` (`ProductCard.tsx`), `ProductImageZoom` (`ProductDetailClient.tsx`), `SizeGuideDialog` (`ProductDetailClient.tsx`), and mobile filter `Drawer` (`ShopCatalogClient.tsx`) are loaded via `next/dynamic(..., { ssr: false })` on demand.
- **Tree-Shaking & Dependency Cleanup**:
  - Marked `packages/shared/package.json` with `"sideEffects": false`, eliminating ~58 KB of unused `zod` schema code from Storefront catalog and PDP client bundles that import pure constants/currency helpers.
  - Removed unused `framer-motion` dependency from `apps/storefront/package.json`.
  - Deferred PDP `recentlyViewedSlugs` tracking (`setTimeout(..., 250)`) and skipped redundant `setLiveProduct` re-renders when SSR product data matches `/products/:slug`.
- **Lazy Analytics**: `AnalyticsScript` only injects Google Tag Manager when `NEXT_PUBLIC_GA_ID` is non-empty, using nonce-authenticated `strategy="afterInteractive"`.
- **Feature Flag (`NEXT_PUBLIC_DISABLE_MOTION=true`)**: Disables CSS/reveal motion globally alongside OS `prefers-reduced-motion: reduce`.
- **Inspecting Bundles Locally**:
  ```bash
  ANALYZE=true npm run build --workspace=apps/storefront
  ```

---

## 3. Measured Production Lighthouse Results (Mobile Profile, Throttled 4G)

All measurements below were captured against **production builds** (`next build` + `next start` behind `scripts/dev-gateway.mjs`, compiled `apps/api/dist/index.js`) using headless Chromium Lighthouse (`docs/lighthouse/*.report.{json,html}`):

| Route | Performance | Accessibility | Best Practices | SEO | LCP | CLS | TBT |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| Storefront `/` | **96** | **100** | **100** | **100** | 1.2 s | 0 | 230 ms |
| Storefront `/shop` | **97** | **100** | **100** | **100** | 1.1 s | 0 | 200 ms |
| Storefront `/products/trak-karachi-apex-high` | **100** | **100** | **100** | **100** | 1.1 s | 0 | 70 ms |
| Admin `/admin/login` | **98** | **100** | **100** | 63* | 0.8 s | 0 | 170 ms |
| Admin `/admin` (authenticated) | **98** | **94** | **100** | 63* | 1.1 s | 0 | 170 ms |
| Admin `/admin/products` (authenticated) | **96** | **95** | **96** | 66* | 1.1 s | 0.005 | 210 ms |
| Admin `/admin/orders/:id` (authenticated) | **93** | **95** | **96** | 66* | 1.5 s | 0 | 330 ms |

\* Admin SEO scores reflect intentional `noindex, nofollow, noarchive` directives (`X-Robots-Tag`, meta robots, and `/admin/robots.txt`).

### Root Causes Fixed During Phase 6 Optimization

- **Admin `/admin/login` (87 -> 98 Performance, LCP 3.1 s -> 0.8 s)**: Moved `next/font/google` declarations out of global layout client re-renders, switched to static non-blocking server shell (`AdminLoginClient`) without awaiting blocking `/auth/me` before hero paint.
- **Storefront `/shop` (76 -> 97 Performance, CLS 0.586 -> 0)**: Replaced outer `<Suspense fallback={...}>` around `ShopCatalogClient` (which caused the footer to drop ~4,000 px on hydration when `useSearchParams()` suspended) with server-parsed `initialFilters` and an internal `fallback={null}` URL observer (`SearchParamsSync`).
- **Storefront PDP (84 -> 100 Performance, TBT 570 ms -> 70 ms)**: Tree-shook `zod` from `@trak/shared`, deferred `CartDrawer`/`SearchModal`/`SizeGuideDialog`, avoided redundant hydration state commits when SSR matched live API data, and delayed `recentlyViewed` localStorage updates past TTI.

---

## 4. `/shop` Caching Before vs After & Cold-Start Timings (Production)

Measured via sequential `curl` requests against `http://127.0.0.1:3000/shop`:

- **Before (`force-dynamic`)**: `0.182 s`, `0.040 s`, `0.035 s`, `0.032 s`, `0.030 s` (unfiltered requests hit Express API on every view).
- **After (`force-cache`, `revalidate: 45`, tags `['products', 'shop-catalog']`)**:
  - **Cold start directly after gateway + API boot**: `4.043 s` (includes initial API + MongoDB warm-up and initial Next cache population)
  - **Warm cached unfiltered `/shop` runs**: `0.037 s`, `0.036 s`, `0.027 s`, `0.030 s` (median ~`0.030 s`)
  - **Filtered query (`?category=running`)**: `0.033 s`, `0.017 s`, `0.016 s`
- **Invalidation**: Admin product/collection mutations trigger `POST /api/revalidate` (`revalidateTag('products')`, `revalidateTag('shop-catalog')`, `revalidateTag('product-<slug>')`, `revalidatePath('/shop')`), verified cross-app in `apps/admin/e2e/admin.spec.ts`.

---

## 5. Express API Load Benchmark (Production `dist/index.js`)

Measured at **20 concurrent workers × 5 seconds** directly against `http://127.0.0.1:4000`:

| Endpoint | Requests | Errors | RPS | p50 | p95 | p99 |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| `GET /api/v1/products` | 2,575 | **0** | 513 | 31.21 ms | 72.39 ms | 90.90 ms |
| `GET /api/v1/products/trak-karachi-apex-high` | 1,491 | **0** | 296 | 66.52 ms | 93.11 ms | 109.07 ms |
| `GET /api/v1/cms` | 7,426 | **0** | 1,483 | 12.04 ms | 24.43 ms | 29.86 ms |
| `GET /api/v1/shipping/quote?city=Lahore&subtotalPaisa=500000` | 4,537 | **0** | 904 | 20.89 ms | 33.62 ms | 43.85 ms |

---

## 6. Express API Cold-Start Keep-Alive Guide (Free-Tier Hosting)

When deploying `apps/api` on free tiers that spin down after inactivity:

1. Configure an external HTTP monitor (e.g., UptimeRobot, Better Stack, or GitHub Actions cron) to ping `GET https://<your-api-domain>/health` every **10 minutes** and optionally `GET /ready` every **30 minutes**.
2. `apps/storefront/src/lib/api.ts` enforces a 10 s timeout (`AbortController`) and up to 2 exponential-backoff retries on idempotent `GET` requests, while `serverApi.ts` enforces a 5 s server timeout with graceful fallback rendering.

# TRAK — Editorial Footwear Exhibition & Full-Stack E-Commerce Platform

> **Demo Project Notice:** TRAK is a software engineering portfolio showcase. There are no real products, no real payments, and no real deliveries. Every storefront footer, checkout view, and order confirmation states this transparently.

TRAK treats digital footwear retail like a living exhibition rather than a sterile SKU table. Every silhouette carries its own origin narrative, technical material stack, construction anatomy, EU/UK/US sizing conversion, and colorway matrix—backed by a dedicated **Express REST API (`/api/v1`)**, **MongoDB + Mongoose**, **isolated Next.js Admin Operations Portal**, and **shared Zod contracts**.

---

## Architecture Overview

```mermaid
flowchart LR
  subgraph Client["Browser / Edge"]
    SF["Storefront (Next.js 15 App Router)"]
    AD["Admin Portal (Next.js 15 App Router, Isolated Auth)"]
  end

  subgraph Backend["Express API (/api/v1)"]
    API["Express + TypeScript + Zod Validation"]
    AUTH["Argon2id + Dual-Secret JWT + RBAC"]
    ORD["Order State Machine & Stock Lock"]
    PAY["Mock Gateway + HMAC-SHA256 Webhooks"]
    COU["Pakistan Courier Service"]
    MAIL["Email Template & Preview Logger"]
  end

  subgraph Data["Persistence & Integrations"]
    DB[("MongoDB Atlas / Replica Set")]
    RED[("Upstash Redis / In-Memory Fallback")]
    CDN[("Cloudinary / Local /uploads Fallback")]
    SEED["DummyJSON Snapshot + TRAK Editorial Seed"]
  end

  SF -->|"SSR / RSC + Client Fetch"| API
  AD -->|"Admin JWT + RBAC"| API
  API --> AUTH
  API --> ORD
  API --> PAY
  API --> COU
  API --> MAIL
  API <--> DB
  API <--> RED
  API <--> CDN
  SEED -->|"Offline-Safe Seed & Reset"| DB
```

```
trak-monorepo/
├── packages/shared/       # Zod validation schemas, PKR integer paisa helpers, RBAC, courier rates
├── apps/api/              # Express.js REST API v1, Mongoose models, seed/reset, OpenAPI docs
├── apps/storefront/       # Customer Next.js 15 App Router storefront (21+ routes, SSR + SEO)
├── apps/admin/            # Isolated Next.js 15 RBAC Operations Portal (/admin, noindex)
├── scripts/dev-gateway.mjs# Unified local port-3000 reverse proxy for previewing all 3 apps together
├── docker-compose.yml     # MongoDB 7 (rs0) + Redis 7 + API + Storefront + Admin
└── .github/workflows/ci.yml
```

---

## Mandatory Tech Stack

- **Customer Storefront:** Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS v4, Framer Motion
- **Admin Portal:** Separate Next.js 15 App Router app (`basePath: /admin`), isolated auth & `noindex` headers
- **Backend API:** Express.js + TypeScript (`/api/v1`), OpenAPI/Swagger (`/api/v1/docs`)
- **Database:** MongoDB + Mongoose (automatic `MongoMemoryReplSet` fallback when `MONGODB_URI` is unset)
- **Shared Contracts:** `@trak/shared` (Zod schemas, TypeScript DTOs, integer paisa currency math, order state machine)
- **Optional Integrations with Graceful Fallbacks:** Upstash Redis (in-memory sliding window fallback), Cloudinary (confined local `/uploads` fallback), SMTP/Ethereal email (logged preview fallback)

---

## Quick Start

### 1. Local Development (Zero-Config In-Memory Fallback)

```bash
npm install
npm run build
npm run dev
```

The unified gateway (`scripts/dev-gateway.mjs`) starts all three applications cleanly on port `3000`:
- **Storefront:** `http://localhost:3000`
- **Admin Portal:** `http://localhost:3000/admin`
- **API & Swagger Docs:** `http://localhost:3000/api/v1/docs`

> On boot, the API seeds 10 footwear silhouettes, 60+ colorway × EU size variants, 4 editorial collections/drops, demo orders (`TRK-2026-1001`..`1005`), coupons, and reviews—falling back automatically to `apps/api/src/seed/dummyjson-raw.json` if DummyJSON is unreachable.

### 2. Docker Compose (Full Local Infrastructure)

```bash
docker compose up --build
```
Starts MongoDB 7 replica set (`rs0`), Redis 7, Express API (`:4000`), Storefront (`:3001`), and Admin (`:3002`).

### 3. Production Deployment Split
- **Storefront (`apps/storefront`) -> Vercel:** Root directory `apps/storefront`, uses `apps/storefront/vercel.json`. Set `NEXT_PUBLIC_SITE_URL`, `NEXT_PUBLIC_API_URL`, `API_INTERNAL_URL`.
- **Admin Portal (`apps/admin`) -> Vercel (separate project):** Root directory `apps/admin`, uses `apps/admin/vercel.json`. Set `NEXT_PUBLIC_ADMIN_BASE_PATH=` (empty for root domain) or `/admin`, plus `NEXT_PUBLIC_ADMIN_API_URL`.
- **Express API (`apps/api`) -> Render / Railway / Fly.io:** Uses `render.yaml` and MongoDB Atlas URI.

### 4. Commands

```bash
npm run typecheck    # Strict TypeScript check across all 4 workspaces
npm run lint         # ESLint + TypeScript lint across all workspaces
npm run test         # Vitest unit (shared) + integration/concurrency (api) tests
npm run seed         # Idempotent seed
npm run reset-demo   # Restore pristine demo state on demand
```

---

## Demo Credentials & Coupons

> **`PUBLIC_DEMO_MODE`:** Enabled (`PUBLIC_DEMO_MODE=true`) by default so the public `/admin/login` screen exposes only the safe one-click **Log in as Demo Admin** button and hides privileged role credentials from the UI. Set `PUBLIC_DEMO_MODE=false` locally to display clickable role presets on the login screen.

| Role | Email | Password | Capabilities |
| :--- | :--- | :--- | :--- |
| Customer | `ayesha@trak.demo` | `TrakUser2026!` | Saved addresses, wishlist, order history, reviews |
| Owner (Super Admin) | `owner@trak.demo` | `TrakAdmin2026!` | Full access, staff management, Demo Reset (`demo:reset`) |
| Admin | `admin@trak.demo` | `TrakAdmin2026!` | Full catalog, inventory, orders, CMS, and settings |
| Product Manager | `products@trak.demo` | `TrakAdmin2026!` | Catalog, product media, inventory stock adjustments |
| Order Manager | `orders@trak.demo` | `TrakAdmin2026!` | Orders, fulfillment transitions, courier tracking, refunds |
| Analyst | `analyst@trak.demo` | `TrakAdmin2026!` | Read-only dashboards, analytics, audit logs, and exports |
| Demo Reviewer | `demo-admin@trak.demo` | `TrakDemo2026!` | Safe read/preview (destructive deletes, refunds, resets, >1 MB uploads disabled) |

**Active Demo Coupons:** `TRAK10` (10% off above PKR 10,000), `KARACHI500` (PKR 500 off), `FREESHIP` (free shipping), `EXPIRED20` (expired test coupon).

---

## Challenges & Architectural Decisions

1. **Integer Paisa Currency Arithmetic (`1 PKR = 100 paisa`):**
   Floating-point JS numbers introduce rounding drift during percentage discounts and line-item totals. All prices, discounts, courier rates, and order totals are computed and stored as safe integers in `@trak/shared` (`money.ts`) and verified exclusively server-side during checkout.
2. **Last-Item Concurrency & Idempotent Checkout:**
   Two buyers clicking "Place Order" simultaneously on the final EU 42 pair must never oversell. `orderService.ts` executes atomic conditional updates (`findOneAndUpdate({ _id, stock: { $gte: quantity } }, { $inc: { stock: -quantity } })`) inside MongoDB replica-set transactions (with compensating rollback if standalone), plus request-level `idempotencyKey` deduplication.
3. **Isolated Storefront vs. Admin Authentication:**
   Admin and Customer sessions use separate signing secrets (`ADMIN_JWT_*` vs. `JWT_*`), separate cookie paths, and explicit server-side RBAC permission checks (`OWNER`, `PRODUCT_MANAGER`, `ORDER_MANAGER`, `DEMO_ADMIN`).
4. **Offline-Resilient External Catalog Strategy:**
   DummyJSON (`mens-shoes` and `womens-shoes`) is never called from the browser. Product media was downloaded once into `apps/storefront/public/images/products/` (served through `next/image` with AVIF/WebP optimization), and `apps/api/src/seed/dummyjson-raw.json` guarantees full seeding even if external APIs are offline.
5. **Single-Port Preview Gateway vs. Multi-Service Deployability:**
   Each app builds and deploys independently (`vercel.json` + `render.yaml`), while `scripts/dev-gateway.mjs` bridges `/api/v1/*`, `/admin/*`, and `/*` onto port `3000` for unified local or containerized previewing.

---

## OWASP Top 10 Security Checklist

- **A01 Broken Access Control:** Object-level ownership verification on customer orders, confirmation tokens/email match, and per-route RBAC middleware (`requirePermission`) on every `/api/v1/admin/*` endpoint.
- **A02 Cryptographic Failures:** Argon2id password hashing (`@node-rs/argon2`), hashed refresh tokens stored server-side, timing-safe HMAC-SHA256 webhook verification (`crypto.timingSafeEqual`), and zero secrets committed.
- **A03 Injection:** Strict Zod validation on all params, queries, and bodies; `express-mongo-sanitize` strips `$` and `.` operator keys; zero raw HTML injection.
- **A04 Insecure Design:** Server-authoritative cart pricing, atomic stock reservation, idempotency keys on checkout and webhooks, and explicit order state machine transitions (`PENDING -> CONFIRMED -> PACKED -> SHIPPED -> DELIVERED`).
- **A05 Security Misconfiguration:** `helmet` security headers, strict CORS allowlist, `noindex, nofollow` + `X-Robots-Tag` on `/admin`, `cart`, `checkout`, and `account`.
- **A07 Identification & Authentication Failures:** HttpOnly refresh cookies, short-lived access tokens, rate-limited `/auth/login`, `/admin/auth/login`, and `/checkout` endpoints.
- **A08 Software & Data Integrity Failures:** Multipart file uploads validate magic-byte signatures (JPG/PNG/WebP), enforce size caps (2 MB / 1 MB Demo), and confine local storage paths via `path.basename`.
- **A09 Security Logging & Monitoring:** Structured request logs and immutable `AuditLog` collection capturing actor, role, action, and target resource for all admin mutations.

---

## Technical SEO & Performance Checklist

- **Dynamic Metadata & OpenGraph:** Every page defines `generateMetadata` with canonical URLs, OpenGraph cards, and Twitter metadata.
- **Structured Data (`JSON-LD`):** `Organization` + `WebSite` schema in root layout; `Product` + `AggregateRating` + `Offer` (`PKR`) + `BreadcrumbList` on `/products/[slug]`.
- **Crawl Control:** Dynamic `/sitemap.xml` covering static pages, collections, products, and journal stories; `/robots.txt` blocking `/cart`, `/checkout`, `/account`, `/order-confirmation`, and `/api/`.
- **Core Web Vitals & Cold-Start Mitigation:**
  - *LCP:* Self-hosted local imagery through `next/image` with `priority` on hero and primary exhibition shot.
  - *CLS:* Explicit aspect-ratio containers (`aspect-[4/5]`, `aspect-[4/3]`) and `tabular-nums` on all prices and timers.
  - *INP:* Compositor-only Framer Motion transitions (`transform`, `opacity`) honoring `prefers-reduced-motion`.
  - *Cold-Start:* `SafeGet` server fetches use `revalidate: 30` with static editorial fallback and `/api/v1/health` readiness probes.

---

## 3-Minute Portfolio Walkthrough Script

1. **0:00 — Editorial First Impression (`/`):** Highlight the full-viewport Kinetic Asphalt campaign, announcement bar, 3-zone navigation, and live drop countdown. Point out the unobtrusive demo disclaimer in the footer.
2. **0:40 — Filtering & Search (`/shop` & `/` Search Overlay):** Filter by category, collection, EU size, and PKR price range; test instant search (`/` or header magnifying icon) to open a silhouette.
3. **1:10 — Product Exhibition Story (`/products/trak-karachi-apex-high`):** Switch colorways and EU sizes (notice live low-stock indicator), scroll through the Origin Narrative, Materials Stack, and Interactive Size Guide, then add a pair to the Exhibition Bag drawer.
4. **1:45 — Pakistan Checkout & Simulated Gateway (`/checkout`):** Enter a Pakistani phone (`03001234567`) and city (e.g., Karachi vs. Islamabad to show city-based courier pricing), apply `TRAK10`, select **Card (Test Mode)**, place the order, and inspect `/order-confirmation/[orderNumber]` and live parcel tracking (`/track`).
5. **2:25 — Isolated RBAC Admin Portal (`/admin`):** Click **One-Click Demo Admin Login**, review the revenue/low-stock dashboard, adjust variant stock or advance an order status to `SHIPPED` (auto-generating courier tracking), inspect the **Email Previews** & **Audit Logs**, and trigger **Reset Demo Data** to return the store to pristine state.

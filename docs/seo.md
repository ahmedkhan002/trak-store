# TRAK Footwear — Technical SEO, Pakistan Keyword Strategy & Verification

> **Portfolio Note:** TRAK is a non-commercial portfolio showcase. All product SEO, structured data, and keyword architecture are engineered to production standards for demonstration.

---

## 1. Pakistan-Focused Keyword Architecture

| Page / Intent | Primary Keywords (Pakistan / PKR) | Secondary Long-Tail Keywords | Target Route |
| :--- | :--- | :--- | :--- |
| Brand / Exhibition Home | architectural sneakers pakistan, editorial footwear pakistan | pkr sneaker store online, premium runners karachi lahore | `/` |
| Full Catalog | buy running shoes pakistan pkr, sneakers online karachi | breathable summer sneakers pakistan, eu 42 shoes pkr | `/shop` |
| Kinetic Asphalt | concrete running shoes pakistan, cushioned trainers pkr | clifton running shoes karachi, eva midsole sneakers pkr | `/collections/kinetic-asphalt` |
| Monolith Drops | limited drop sneakers pakistan, studio batch shoes pkr | numbered sneakers karachi, monolith footwear pakistan | `/collections/monolith-drops` |
| Coastal Drift | casual linen sneakers pakistan, slip on mules karachi | lightweight summer footwear pkr, breathable coastal trainers | `/collections/coastal-drift` |
| Heritage Stride | minimalist leather loafers pakistan, court sneakers lahore | full-grain leather shoes islamabad, smart casual sneakers pkr | `/collections/heritage-stride` |
| Product Detail (PDP) | `<product-title> pkr`, buy `<silhouette>` karachi | eu size chart `<category>`, nitrogen eva outsole sneaker | `/products/[slug]` |
| Journal & Field Notes | sneaker construction journal pakistan, midsole engineering | running karachi sea view clifton, leather grain durability | `/journal` & `/journal/[slug]` |
| Size Conversion Guide | shoe size conversion eu uk us pakistan, sneaker size chart cm | eu 42 to uk size pakistan, foot length cm chart | `/size-guide` |
| Shipping & Courier | courier delivery charges pakistan sneakers, cod shoes karachi | lahore islamabad peshawar courier charges pkr | `/shipping-returns` |

---

## 2. Per-Collection Editorial SEO Copy

- **Kinetic Asphalt (`/collections/kinetic-asphalt`)**:  
  *Engineered for dawn pacing along Clifton and Canal Road concrete. Dual-density EVA midsoles paired with high-abrasion carbon rubber lugs soften harsh urban aggregate without sacrificing road feel — priced transparently in PKR with 2–3 day courier dispatch.*
- **Monolith Drops (`/collections/monolith-drops`)**:  
  *Small-batch studio releases numbered at the Karachi pattern workshop. Each drop features live per-EU-size stock locking, atomic checkout reservation, and transparent restock notifications for Pakistani collectors.*
- **Coastal Drift (`/collections/coastal-drift`)**:  
  *Constructed for humid coastal afternoons using breathable open-weave meshes, unlined suede counters, and moisture-wicking ortholite footbeds built for effortless all-day transitions.*
- **Heritage Stride (`/collections/heritage-stride`)**:  
  *Minimalist full-grain leather silhouettes anchored by 360-degree stitched cupsoles. Designed in calm chalk, obsidian, and burnished earth tones for clean daily rotation across Karachi, Lahore, and Islamabad.*

---

## 3. Internal Linking Architecture Map

```
/ (Home Exhibition)
├── Primary Nav ──▶ /shop (Catalog + URL Filters)
│                   ├──▶ /products/[slug] (PDP + Related 4 Silhouettes + Breadcrumbs)
│                   └──▶ /size-guide (EU / UK / US / cm Chart)
├── Primary Nav ──▶ /collections (Collections & Drops Hub)
│                   ├──▶ /collections/kinetic-asphalt
│                   ├──▶ /collections/monolith-drops
│                   ├──▶ /collections/coastal-drift
│                   └──▶ /collections/heritage-stride
├── Primary Nav ──▶ /journal ──▶ /journal/[slug] (Cross-linked to Shop & Collections)
└── Support Footer ─▶ /about, /faq, /shipping-returns, /contact, /privacy, /terms
```

---

## 4. Technical SEO Controls & Production Verification

Verified against the production build on `http://127.0.0.1:3000`:

1. **Metadata API & Canonicals**:
   - Every indexable route emits a **unique `<title>`**, `<meta name="description">`, `<link rel="canonical">`, `og:title`/`og:description`, and `twitter:card`.
   - Product pages use `title: { absolute: seo.metaTitle }` when an admin SEO override already contains brand suffixing, preventing duplicate `| TRAK Footwear` suffixes.
   - `/products/[slug]/opengraph-image` dynamically renders social cards via `next/og` (`ImageResponse`).
2. **Crawl Budget & `noindex` Hygiene**:
   - Storefront `/robots.txt` allows `/` and disallows `/admin`, `/checkout`, `/account`, `/cart`, `/api/`, advertising `sitemap.xml`.
   - Admin `/admin/robots.txt` disallows `/`, and every admin response includes `X-Robots-Tag: noindex, nofollow, noarchive` via middleware.
   - Storefront transactional routes (`/cart`, `/checkout`, `/account`, `/track`, `/order-confirmation/[orderNumber]`) emit `X-Robots-Tag: noindex, nofollow, noarchive` + `<meta name="robots" content="noindex, nofollow" />`. `/search` emits `X-Robots-Tag: noindex, follow`.
3. **Sitemap Purity (`/sitemap.xml`)**:
   - Dynamically rendered from live API catalog (`force-dynamic`), emitting **28 indexable URLs** (static editorial routes, published products, collections, journal essays) with **0 `noindex` routes** (`/track`, `/cart`, `/checkout`, `/account`, `/admin` excluded).
4. **JSON-LD Structured Data (Nonce-Protected)**:
   - `/` (`Organization` + `WebSite` with `SearchAction` -> `/search?q={search_term_string}`)
   - `/products/[slug]` (`Product` with `PKR` `Offer` + live `InStock`/`OutOfStock` + `AggregateRating`, plus `BreadcrumbList`)
   - `/faq` (`FAQPage`)
   - `/journal/[slug]` (`Article`)
   - All JSON-LD `<script>` tags attach per-request `x-nonce` and escape `<` as `\u003c`.
5. **Redirects & Status Codes**:
   - `/product/:slug` → `/products/:slug` (`308` permanent)
   - `/products/trak-karachi-apex` → `/products/trak-karachi-apex-high` (`308` permanent)
   - `/shop/all` → `/shop` (`308` permanent)
   - Non-existent slugs → HTTP `404` (`notFound()`).

---

## 5. Google Rich Results & Search Console Launch Checklist

- [ ] **Google Rich Results Test** (`https://search.google.com/test/rich-results`): Inspect `/`, `/products/trak-karachi-apex-high`, `/faq`, and `/journal/clifton-dawn-mileage-notes` on the deployed production origin to confirm `Product`, `BreadcrumbList`, `FAQPage`, `Article`, and `WebSite` eligibility with zero warnings.
- [ ] **Google Search Console Verification**: Submit `https://<storefront-domain>/sitemap.xml` and run URL Inspection on `/`, `/shop`, and flagship PDPs after setting `NEXT_PUBLIC_SITE_URL` to the production HTTPS domain.
- [ ] **Admin Subdomain/Path Isolation**: Confirm `/admin/*` stays excluded from indexing via `X-Robots-Tag: noindex, nofollow, noarchive` and `/admin/robots.txt`.
- [ ] **404 & Redirect Audit**: Verify legacy slugs return `308` and deleted/draft product URLs return `404` (never soft-404 `200`).

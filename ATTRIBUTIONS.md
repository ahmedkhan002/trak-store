# Image & Asset Attributions

All imagery in TRAK is self-hosted inside `apps/storefront/public/images/` and served locally via `next/image` (no external hotlinking).

## 1. Editorial Campaign & Exhibition Visuals
Located in `apps/storefront/public/images/editorial/`:
- `hero-kinetic-asphalt.jpg` — Bespoke generated studio campaign photograph for TRAK.
- `editorial-craft-atelier.jpg` — Bespoke generated atelier craftsmanship photograph for TRAK.
- `drop-monolith-runner.jpg` — Bespoke generated limited drop exhibition photograph for TRAK.
- `collection-urban-court.jpg` — Bespoke generated Urban Court collection photograph for TRAK.
- `collection-heritage-stride.jpg` — Bespoke generated Heritage Stride collection photograph for TRAK.
- `journal-karachi-run.jpg` — Bespoke generated coastal running journal photograph for TRAK.

## 2. Footwear Product Catalog Photography
Located in `apps/storefront/public/images/products/`:
- Source API: **DummyJSON Public Product API** (`https://dummyjson.com/products/category/mens-shoes` and `womens-shoes`), open-source MIT-licensed mock product catalog.
- Downloaded once at seed-snapshot creation time, renamed semantically for SEO, and self-hosted under `apps/storefront/public/images/products/<slug>/`.
- Paired with original TRAK editorial narratives, materials specifications, and Pakistani PKR pricing.

import { existsSync } from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { hash } from '@node-rs/argon2';
import {
  FREE_SHIPPING_THRESHOLD_PAISA,
  PAKISTAN_CITY_RATES,
  pkrToPaisa,
  type FulfillmentStatus,
  type PaymentMethod,
  type PaymentStatus,
} from '@trak/shared';
import { logger } from '../config/logger.js';
import { cache } from '../config/cache.js';
import {
  AuditLogModel,
  CartModel,
  CmsContentModel,
  CollectionModel,
  ContactMessageModel,
  DiscountModel,
  DropNotificationModel,
  NewsletterModel,
  OrderModel,
  PaymentModel,
  ProductModel,
  ReviewModel,
  ShipmentModel,
  StockMovementModel,
  StoreSettingsModel,
  UserModel,
  VariantModel,
  WishlistModel,
} from '../models/index.js';
import { buildInitialShipmentTimeline, generateTrackingNumber } from '../services/courierService.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SNAPSHOT_PATH = existsSync(path.resolve(__dirname, 'dummyjson-raw.json'))
  ? path.resolve(__dirname, 'dummyjson-raw.json')
  : path.resolve(__dirname, '../../src/seed/dummyjson-raw.json');

interface RawDummyProduct {
  id: number;
  title: string;
  description: string;
  category: string;
  price: number;
  discountPercentage?: number;
  rating?: number;
  stock?: number;
  tags?: string[];
  localImages?: string[];
  reviews?: Array<{ rating: number; comment: string; reviewerName: string; date: string }>;
}

interface TrakProductNarrative {
  slug: string;
  title: string;
  subtitle: string;
  category: 'mens-shoes' | 'womens-shoes' | 'limited-drops' | 'trail-running' | 'court-classics';
  collectionSlug: string;
  pricePkr: number;
  compareAtPkr: number | null;
  isNewArrival: boolean;
  isFeatured: boolean;
  dropHoursFromNow?: number;
  colors: Array<{ name: string; hex: string; code: string }>;
  sizes: number[];
  lowStockSkus?: boolean;
  story: {
    kicker: string;
    origin: string;
    inspiration: string;
    materials: string[];
    construction: string;
    designDetails: string[];
  };
}

const TRAK_NARRATIVES: Record<number, TrakProductNarrative> = {
  88: {
    slug: 'trak-karachi-apex-high',
    title: 'TRAK Apex 01 — Crimson Basalt',
    subtitle: 'High-cut asphalt court silhouette engineered for relentless urban cadence',
    category: 'limited-drops',
    collectionSlug: 'monolith-drops',
    pricePkr: 24500,
    compareAtPkr: 28000,
    isNewArrival: true,
    isFeatured: true,
    dropHoursFromNow: 72,
    colors: [
      { name: 'Crimson Basalt', hex: '#A62626', code: 'CRB' },
      { name: 'Obsidian Chalk', hex: '#181A1F', code: 'OBC' },
    ],
    sizes: [40, 41, 42, 43, 44],
    lowStockSkus: true,
    story: {
      kicker: 'Edition 01 · Clifton Seafront Study',
      origin:
        'Born from late-night concrete court sessions along Karachi’s Clifton seafront, Apex 01 translates brutalist coastal architecture into supportive ankle containment.',
      inspiration:
        'We stripped away ornamental panels to emphasize structural rib lines—balancing high-collar lockdown with breathable forefoot flex under humid coastal heat.',
      materials: [
        'Full-grain drum-dyed cowhide overlays',
        '320gsm ballistic Cordura quarter mesh',
        'Dual-density compression EVA + nitrogen heel pod',
        'High-abrasion natural gum-rubber cupsole',
      ],
      construction:
        '360-degree sidewall stitch-down joins the textured leather upper directly to an internally shanked cupsole, resisting torsional twist on hard concrete.',
      designDetails: [
        'Perforated anatomical toe box for thermal airflow',
        'Waxed flat cotton laces with anodized alloy tips',
        'Removable Ortho-foam footbed stamped with studio batch code',
      ],
    },
  },
  89: {
    slug: 'trak-makran-field-cleat',
    title: 'TRAK Makran 04 — Turf Field',
    subtitle: 'Low-profile directional traction trainer shaped for fast ground transitions',
    category: 'trail-running',
    collectionSlug: 'kinetic-asphalt',
    pricePkr: 19800,
    compareAtPkr: null,
    isNewArrival: true,
    isFeatured: false,
    colors: [
      { name: 'Asphalt Carbon', hex: '#23262E', code: 'ASC' },
      { name: 'Volt Chalk', hex: '#C8F000', code: 'VLC' },
    ],
    sizes: [39, 40, 41, 42, 43, 44],
    story: {
      kicker: 'Field Lab · Makran Coastal Ridge',
      origin:
        'Tested across dry packed earth and urban training grounds, Makran 04 pairs cleat-inspired directional bite with lightweight everyday stability.',
      inspiration:
        'Inspired by tectonic ridge striations along Balochistan’s Makran coast, the outsole lug geometry channels dust outward with every push-off.',
      materials: [
        'Ripstop mono-filament abrasion mesh',
        'Hot-melt TPU mudguard rand',
        'Responsive Pebax-blend forefoot plate',
        'Multi-directional carbon rubber lug sole',
      ],
      construction:
        'No-sew laminated quarter overlays cut internal seam friction while locking the midfoot cleanly over a wide, planted heel base.',
      designDetails: [
        'Reflective 3M heel tab for dawn visibility',
        'Gusseted tongue keeps fine grit and gravel out',
        '4mm heel-to-toe drop tuned for agile footwork',
      ],
    },
  },
  90: {
    slug: 'trak-lahore-kinetic-runner',
    title: 'TRAK Canal 02 — Kinetic Runner',
    subtitle: 'Featherweight retro-futuristic distance runner built for tree-lined boulevards',
    category: 'trail-running',
    collectionSlug: 'kinetic-asphalt',
    pricePkr: 18500,
    compareAtPkr: 21000,
    isNewArrival: true,
    isFeatured: true,
    colors: [
      { name: 'Graphite Mist', hex: '#3D424D', code: 'GRM' },
      { name: 'Bone Sand', hex: '#E6E2D8', code: 'BNS' },
    ],
    sizes: [39, 40, 41, 42, 43, 44, 45],
    story: {
      kicker: 'Distance Archive · Lahore Dawn Miles',
      origin:
        'Conceived for early-morning 10Ks along Lahore’s canal paths before traffic wakes, Canal 02 balances cushioned rebound with crisp road feel.',
      inspiration:
        'Drawing cues from 1980s club marathon trainers and modern kinetic foam sculpting, every curve reduces dead weight without sacrificing heel stability.',
      materials: [
        'Open-cell engineered jacquard knit upper',
        'Brushed microfiber suede heel stabilizer',
        'Supercritical dual-foam rocker midsole',
        'Segmented wet-grip rubber outsole pads',
      ],
      construction:
        'Strobel-lasted interior paired with a decoupled heel crash pad softens heel strike and guides a brisk midfoot roll.',
      designDetails: [
        'Feather-edge collar padding prevents Achilles rub',
        'Speed-lace eyelet geometry locks instep pressure evenly',
        'Weight: 268g per shoe (EU 42)',
      ],
    },
  },
  91: {
    slug: 'trak-chalk-crimson-court',
    title: 'TRAK Shahrah 03 — Chalk Court',
    subtitle: 'Crisp minimalist street trainer anchored by contrast terracotta piping',
    category: 'court-classics',
    collectionSlug: 'court-classics',
    pricePkr: 16900,
    compareAtPkr: null,
    isNewArrival: false,
    isFeatured: true,
    colors: [
      { name: 'Chalk Crimson', hex: '#D94E28', code: 'CHC' },
      { name: 'Pure Bone', hex: '#F3F1EB', code: 'PRB' },
    ],
    sizes: [38, 39, 40, 41, 42, 43],
    story: {
      kicker: 'Studio Core · Concrete Gallery',
      origin:
        'Designed in our studio as an everyday architectural staple that moves effortlessly from creative workspaces to evening dinners.',
      inspiration:
        'Takes cues from modernist brick geometry and clean plaster facades—pairing quiet chalk surfaces with one decisive terracotta line.',
      materials: [
        'Smooth matte full-grain calfskin upper',
        'Pigskin-free breathable bamboo textile lining',
        'Vulcanized natural latex midsole wrap',
        'Herringbone traction rubber outsole',
      ],
      construction:
        'Sidewall-stitched cupsole construction ensures zero sole separation across seasons of daily pavement wear.',
      designDetails: [
        'Debossed tongue crest without loud exterior branding',
        'Reinforced heel counter for zero collapse',
        'Ships with secondary tonal chalk lace set',
      ],
    },
  },
  92: {
    slug: 'trak-monolith-low-trainer',
    title: 'TRAK Monolith 05 — Studio Low',
    subtitle: 'Sculpted low-top exhibition trainer on an elevated architectural sole',
    category: 'mens-shoes',
    collectionSlug: 'monolith-drops',
    pricePkr: 21500,
    compareAtPkr: 24500,
    isNewArrival: true,
    isFeatured: true,
    dropHoursFromNow: 48,
    colors: [
      { name: 'Bone Slate', hex: '#C9C5BB', code: 'BNS' },
      { name: 'Obsidian Matte', hex: '#14171F', code: 'OBM' },
    ],
    sizes: [40, 41, 42, 43, 44],
    lowStockSkus: true,
    story: {
      kicker: 'Limited Batch · Monolith Series',
      origin:
        'A small-batch sculptural study exploring negative space and stacked sole geometry, produced in numbered runs.',
      inspiration:
        'Inspired by raw travertine gallery plinths—weighty in silhouette, surprisingly light underfoot.',
      materials: [
        'Nappa leather + nubuck layered panels',
        'Closed-cell lightweight polyurethane wedge',
        'Molded heel cradle clip',
        'Micro-lug matte rubber tread',
      ],
      construction:
        'Hand-lasted over a custom anatomical wide-forefoot form before cold-cement pressing and perimeter reinforcement stitching.',
      designDetails: [
        'Padded sculptural tongue with hidden lace keeper',
        'Recessed outsole channels shed standing rainwater',
        'Individually numbered interior size label',
      ],
    },
  },
  185: {
    slug: 'trak-indus-woven-mule',
    title: 'TRAK Indus 01 — Atelier Mule',
    subtitle: 'Effortless slip-on silhouette crafted for studio rest and warm evenings',
    category: 'womens-shoes',
    collectionSlug: 'atelier-heritage',
    pricePkr: 11500,
    compareAtPkr: null,
    isNewArrival: false,
    isFeatured: false,
    colors: [
      { name: 'Espresso Umber', hex: '#4A3326', code: 'ESU' },
      { name: 'Obsidian Ink', hex: '#1A1A1D', code: 'OBI' },
    ],
    sizes: [37, 38, 39, 40, 41],
    story: {
      kicker: 'Atelier Craft · Warm Weather Study',
      origin:
        'Created for warm South Asian evenings when breathability and immediate slip-on comfort matter as much as clean silhouette lines.',
      inspiration:
        'Reinterprets traditional hand-braided river sandals through a minimal monochrome lens and contoured cork-foam ergonomics.',
      materials: [
        'Vegetable-tanned twin-tone leather straps',
        'Anatomically contoured cork + EVA footbed',
        'Soft suede-textured heel cup',
        'Flexible crepe-pattern rubber outsole',
      ],
      construction:
        'Layered footbed molds naturally to your arch profile within the first week of wear without losing perimeter structure.',
      designDetails: [
        'Zero-break-in rolled strap edges',
        'Moisture-wicking microsuede insole lining',
        'Featherweight 195g construction',
      ],
    },
  },
  186: {
    slug: 'trak-clifton-sculpted-heel',
    title: 'TRAK Clifton 06 — Sculpted Heel',
    subtitle: 'Architectural block-profile evening shoe balanced for all-night poise',
    category: 'womens-shoes',
    collectionSlug: 'atelier-heritage',
    pricePkr: 17400,
    compareAtPkr: 19900,
    isNewArrival: true,
    isFeatured: true,
    colors: [
      { name: 'Noir Satin', hex: '#141518', code: 'NRS' },
      { name: 'Warm Sand', hex: '#D8CAB8', code: 'WMS' },
    ],
    sizes: [37, 38, 39, 40, 41],
    story: {
      kicker: 'Evening Architecture · Clifton Series',
      origin:
        'Engineered to solve the classic heel trade-off—pairing sharp gallery minimalism with sneaker-grade forefoot cushioning.',
      inspiration:
        'Inspired by cantilevered concrete staircases where weight distribution feels effortless despite crisp angles.',
      materials: [
        'Supple Italian-finish calfskin upper',
        '4mm high-rebound Poron forefoot cushion',
        'Internally steel-reinforced heel stem',
        'Textured anti-slip buff leather outsole',
      ],
      construction:
        'Shifted heel center-of-gravity sits directly beneath the calcaneus, cutting forefoot pressure by 28% compared to classic stilettos.',
      designDetails: [
        'Tapered square-almond toe geometry',
        'Seamless heel counter prevents blistering',
        'Subtle brushed brass sole rivet',
      ],
    },
  },
  187: {
    slug: 'trak-brass-horizon-pump',
    title: 'TRAK Horizon 07 — Burnished Gold',
    subtitle: 'Luminous metallic evening silhouette celebrating South Asian festivity',
    category: 'womens-shoes',
    collectionSlug: 'atelier-heritage',
    pricePkr: 15900,
    compareAtPkr: null,
    isNewArrival: false,
    isFeatured: false,
    colors: [
      { name: 'Burnished Brass', hex: '#C49A45', code: 'BRB' },
      { name: 'Champagne Bone', hex: '#EAE0CC', code: 'CHB' },
    ],
    sizes: [37, 38, 39, 40, 41],
    story: {
      kicker: 'Festive Capsule · Metallic Archive',
      origin:
        'Designed for milestone celebrations and winter weddings across Lahore, Islamabad, and Karachi without sacrificing multi-hour comfort.',
      inspiration:
        'Captures the muted glow of hand-hammered brassware under warm lantern light—luminous rather than flashy.',
      materials: [
        'Metallic foil-laminated lambskin upper',
        'Memory-foam arch support pillow',
        'Breathable natural leather lining',
        'Scored traction resin outsole',
      ],
      construction:
        'Hand-pleated vamp edges eliminate rigid pinch points while cradling the midfoot securely.',
      designDetails: [
        'Balanced 65mm architectural heel pitch',
        'Hidden elastic collar recovery insert',
        'Arrives in reusable linen dust bag',
      ],
    },
  },
  188: {
    slug: 'trak-rawalpindi-loafer-flat',
    title: 'TRAK Pindi 02 — Heritage Flat',
    subtitle: 'Tailored slip-on flat crafted for studio-to-gallery versatility',
    category: 'court-classics',
    collectionSlug: 'court-classics',
    pricePkr: 13200,
    compareAtPkr: 15000,
    isNewArrival: false,
    isFeatured: false,
    colors: [
      { name: 'Chestnut Clay', hex: '#8B4A32', code: 'CHC' },
      { name: 'Slate Charcoal', hex: '#2F333B', code: 'SLC' },
    ],
    sizes: [37, 38, 39, 40, 41, 42],
    story: {
      kicker: 'Heritage Line · Saddle Craft',
      origin:
        'A tribute to Rawalpindi’s historic Saddar leather workshops, re-engineered with flexible modern strobel construction.',
      inspiration:
        'Clean moccasin apron proportions paired with hidden sneaker-like shock absorption.',
      materials: [
        'Waxed pull-up saddle leather',
        'Cushioned dual-layer latex insole',
        'Hand-stitched collar binding',
        'Low-profile ribbed rubber driver sole',
      ],
      construction:
        'Sacchetto bag construction wraps the foot like a glove, allowing 180-degree natural forefoot flex.',
      designDetails: [
        'Tonal hand-burnished toe cap',
        'Slip-resistant heel pod wrap',
        'Develops a rich patina over months of wear',
      ],
    },
  },
  189: {
    slug: 'trak-crimson-atelier-court',
    title: 'TRAK Lahore 08 — Terracotta Court',
    subtitle: 'Statement red suede-leather hybrid celebrating Mughal sandstone warmth',
    category: 'limited-drops',
    collectionSlug: 'monolith-drops',
    pricePkr: 19200,
    compareAtPkr: 22500,
    isNewArrival: true,
    isFeatured: true,
    dropHoursFromNow: 96,
    colors: [
      { name: 'Terracotta Crimson', hex: '#B93129', code: 'TRC' },
      { name: 'Warm Chalk', hex: '#F0ECE1', code: 'WCH' },
    ],
    sizes: [37, 38, 39, 40, 41, 42],
    lowStockSkus: true,
    story: {
      kicker: 'Limited Capsule · Walled City Red',
      origin:
        'Dyed to echo sun-baked terracotta brickwork in Lahore’s Walled City, Lahore 08 anchors monochrome outfits with quiet confidence.',
      inspiration:
        'Bridges classic court tailoring and expressive pigment depth without loud logos or chrome hardware.',
      materials: [
        'Water-repellent split suede + smooth leather trim',
        'Moisture-balancing textile lining',
        'Cushioned micro-cellular EVA wedge',
        'Non-marking solid rubber outsole',
      ],
      construction:
        'Double-row lock-stitching secures the suede mudguard to a clean cupsole frame built for high daily mileage.',
      designDetails: [
        'Tonal flat waxed cotton laces',
        'Padded Achilles collar pillow',
        'Batch-numbered footbed foil print',
      ],
    },
  },
};

async function loadRawProducts(): Promise<RawDummyProduct[]> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    const [mRes, wRes] = await Promise.all([
      fetch('https://dummyjson.com/products/category/mens-shoes', { signal: controller.signal }),
      fetch('https://dummyjson.com/products/category/womens-shoes', { signal: controller.signal }),
    ]);
    clearTimeout(timer);
    if (mRes.ok && wRes.ok) {
      const m = (await mRes.json()) as { products: RawDummyProduct[] };
      const w = (await wRes.json()) as { products: RawDummyProduct[] };
      const combined = [...m.products, ...w.products];
      if (combined.length >= 10) {
        // Attach localImages from snapshot so images are always self-hosted via next/image
        const snapshotRaw = JSON.parse(await fs.readFile(SNAPSHOT_PATH, 'utf-8')) as RawDummyProduct[];
        const localById = new Map(snapshotRaw.map((p) => [p.id, p.localImages]));
        return combined.map((p) => ({
          ...p,
          localImages: localById.get(p.id) ?? p.localImages ?? [],
        }));
      }
    }
  } catch {
    logger.warn('Live DummyJSON unavailable; falling back to committed seed-snapshot');
  }

  const raw = await fs.readFile(SNAPSHOT_PATH, 'utf-8');
  return JSON.parse(raw) as RawDummyProduct[];
}

export async function seedDatabase(options: { reset?: boolean } = {}): Promise<{
  products: number;
  variants: number;
  orders: number;
}> {
  const existingProducts = await ProductModel.countDocuments();
  if (!options.reset && existingProducts > 0) {
    return {
      products: existingProducts,
      variants: await VariantModel.countDocuments(),
      orders: await OrderModel.countDocuments(),
    };
  }

  if (options.reset) {
    await Promise.all([
      UserModel.deleteMany({}),
      CollectionModel.deleteMany({}),
      ProductModel.deleteMany({}),
      VariantModel.deleteMany({}),
      CartModel.deleteMany({}),
      DiscountModel.deleteMany({}),
      OrderModel.deleteMany({}),
      PaymentModel.deleteMany({}),
      ShipmentModel.deleteMany({}),
      ReviewModel.deleteMany({}),
      WishlistModel.deleteMany({}),
      StockMovementModel.deleteMany({}),
      CmsContentModel.deleteMany({}),
      AuditLogModel.deleteMany({}),
      NewsletterModel.deleteMany({}),
      DropNotificationModel.deleteMany({}),
      ContactMessageModel.deleteMany({}),
      StoreSettingsModel.deleteMany({}),
    ]);
    await cache.delPrefix('catalog:');
    await cache.delPrefix('cms:');
  }

  // 1. Seed Collections & Drops
  const collections = [
    {
      slug: 'kinetic-asphalt',
      title: 'Kinetic Asphalt',
      subtitle: 'Technical road & terrain runners engineered for Pakistani pavement.',
      story:
        'Built around responsive dual-foam midsoles and abrasion-resistant ripstop, Kinetic Asphalt studies how stride energy interacts with urban concrete at dawn.',
      heroImage: '/images/editorial/hero-kinetic-asphalt.jpg',
      isDrop: false,
      dropEndsAt: null,
      sortOrder: 1,
    },
    {
      slug: 'monolith-drops',
      title: 'Monolith Drops',
      subtitle: 'Small-batch numbered silhouettes released in limited studio runs.',
      story:
        'Each Monolith release explores architectural sole geometry and tactile leather layering—produced in strictly capped quantities with transparent live stock.',
      heroImage: '/images/editorial/drop-monolith-runner.jpg',
      isDrop: true,
      dropEndsAt: new Date(Date.now() + 72 * 3600 * 1000),
      sortOrder: 2,
    },
    {
      slug: 'court-classics',
      title: 'Court Classics',
      subtitle: 'Minimalist stitched cupsoles anchored in quiet proportion.',
      story:
        'Uncluttered silhouettes designed to pair effortlessly across studio days and late-night city walks.',
      heroImage: '/images/editorial/collection-urban-court.jpg',
      isDrop: false,
      dropEndsAt: null,
      sortOrder: 3,
    },
    {
      slug: 'atelier-heritage',
      title: 'Atelier Heritage',
      subtitle: 'Hand-lasted leather forms and evening profiles with all-day comfort.',
      story:
        'Combining South Asian craft sensibilities with modern ergonomic cushioning beneath every arch.',
      heroImage: '/images/editorial/collection-heritage-stride.jpg',
      isDrop: false,
      dropEndsAt: null,
      sortOrder: 4,
    },
  ];
  await CollectionModel.insertMany(collections);

  // 2. Seed Users (Customer + RBAC Admin accounts)
  const customerPass = await hash('TrakUser2026!', { algorithm: 2 });
  const adminPass = await hash('TrakAdmin2026!', { algorithm: 2 });
  const demoPass = await hash('TrakDemo2026!', { algorithm: 2 });

  const [
    ayesha,
    bilal,
    ownerUser,
    demoAdminUser,
    orderMgrUser,
    _adminUser,
    _productMgrUser,
    _analystUser,
  ] = await UserModel.insertMany([
    {
      name: 'Ayesha Siddiqui',
      email: 'ayesha@trak.demo',
      passwordHash: customerPass,
      role: 'CUSTOMER',
      phone: '+923001234567',
      savedAddresses: [
        {
          label: 'Home — Clifton',
          fullName: 'Ayesha Siddiqui',
          phone: '+923001234567',
          province: 'Sindh',
          city: 'Karachi',
          area: 'Block 4, Clifton',
          landmark: 'Near Boat Basin Park',
          postalCode: '75600',
          isDefault: true,
        },
      ],
      notes: ['Prefers evening courier delivery after 5 PM.'],
    },
    {
      name: 'Bilal Tariq',
      email: 'bilal@trak.demo',
      passwordHash: customerPass,
      role: 'CUSTOMER',
      phone: '03219876543',
      savedAddresses: [
        {
          label: 'Studio — Gulberg III',
          fullName: 'Bilal Tariq',
          phone: '03219876543',
          province: 'Punjab',
          city: 'Lahore',
          area: 'Gulberg III, Main Boulevard',
          landmark: 'Opposite Liberty Roundabout',
          postalCode: '54660',
          isDefault: true,
        },
      ],
      notes: ['Repeat runner shoe collector.'],
    },
    {
      name: 'Zainab Raza (Owner)',
      email: 'owner@trak.demo',
      passwordHash: adminPass,
      role: 'OWNER',
      phone: '+923331112233',
    },
    {
      name: 'Demo Reviewer',
      email: 'demo-admin@trak.demo',
      passwordHash: demoPass,
      role: 'DEMO_ADMIN',
      phone: '+923009998877',
    },
    {
      name: 'Hamza Malik (Orders)',
      email: 'orders@trak.demo',
      passwordHash: adminPass,
      role: 'ORDER_MANAGER',
      phone: '+923451122334',
    },
    {
      name: 'Sana Tariq (Admin)',
      email: 'admin@trak.demo',
      passwordHash: adminPass,
      role: 'ADMIN',
      phone: '+923012233445',
    },
    {
      name: 'Saad Qureshi (Product)',
      email: 'products@trak.demo',
      passwordHash: adminPass,
      role: 'PRODUCT_MANAGER',
      phone: '+923345566778',
    },
    {
      name: 'Hira Nawaz (Analyst)',
      email: 'analyst@trak.demo',
      passwordHash: adminPass,
      role: 'ANALYST',
      phone: '+923129988776',
    },
  ]);
  if (!ayesha || !bilal || !ownerUser || !demoAdminUser || !orderMgrUser) {
    throw new Error('Failed to seed users');
  }

  // 3. Seed Products + Variants + Reviews from DummyJSON + TRAK Narratives
  const rawProducts = await loadRawProducts();
  const createdProducts: Array<{
    _id: unknown;
    slug: string;
    title: string;
    pricePaisa: number;
    images: string[];
    variants: Array<{ _id: unknown; sku: string; colorName: string; sizeEu: number; stock: number }>;
  }> = [];

  for (const raw of rawProducts) {
    const narrative = TRAK_NARRATIVES[raw.id];
    if (!narrative) continue;

    const images =
      raw.localImages && raw.localImages.length > 0
        ? raw.localImages
        : ['/images/editorial/hero-kinetic-asphalt.jpg'];

    const product = await ProductModel.create({
      title: narrative.title,
      slug: narrative.slug,
      subtitle: narrative.subtitle,
      description: `${narrative.subtitle} ${narrative.story.origin}`,
      category: narrative.category,
      collectionSlug: narrative.collectionSlug,
      tags: Array.from(new Set([...(raw.tags || []), narrative.collectionSlug, 'trak-atelier'])),
      pricePaisa: pkrToPaisa(narrative.pricePkr),
      compareAtPricePaisa: narrative.compareAtPkr ? pkrToPaisa(narrative.compareAtPkr) : null,
      images,
      status: 'PUBLISHED',
      isNewArrival: narrative.isNewArrival,
      isFeatured: narrative.isFeatured,
      dropEndsAt: narrative.dropHoursFromNow
        ? new Date(Date.now() + narrative.dropHoursFromNow * 3600 * 1000)
        : null,
      story: narrative.story,
      seo: {
        metaTitle: `${narrative.title} | TRAK Footwear Pakistan`,
        metaDescription: `${narrative.subtitle} Hand-finished storytelling footwear with tracked PKR nationwide delivery.`,
        ogImage: images[0],
      },
      ratingAverage: raw.rating || 4.7,
      reviewCount: (raw.reviews?.length || 0) + 1,
    });

    const variantsToCreate = [];
    for (const color of narrative.colors) {
      for (const sizeEu of narrative.sizes) {
        const sku = `TRK-${raw.id}-${color.code}-${sizeEu}`;
        let stock = ((raw.id + sizeEu) % 9) + 4; // 4–12 pairs
        if (narrative.lowStockSkus && sizeEu === 42) {
          stock = 1; // Explicit "last pair" / low stock signal for testing race conditions
        } else if (narrative.lowStockSkus && sizeEu === 43) {
          stock = 2;
        }
        variantsToCreate.push({
          productId: product._id,
          sku,
          colorName: color.name,
          colorHex: color.hex,
          sizeEu,
          stock,
          lowStockThreshold: 3,
        });
      }
    }

    const insertedVariants = await VariantModel.insertMany(variantsToCreate);

    await StockMovementModel.insertMany(
      insertedVariants.map((v) => ({
        variantId: v._id,
        productId: product._id,
        sku: v.sku,
        delta: v.stock,
        previousStock: 0,
        newStock: v.stock,
        reason: 'SEED',
        note: 'Initial studio seed inventory',
        actorEmail: ownerUser.email,
      }))
    );

    const reviewDocs = [
      {
        productId: product._id,
        userId: ayesha._id,
        authorName: 'Ayesha S. (Karachi)',
        rating: 5,
        title: 'Balanced all-day comfort and crisp finishing',
        comment:
          'Wore these across Clifton and Shahrah-e-Faisal all week. True to EU sizing and the leather grain feels substantial right out of the box.',
        verifiedPurchase: true,
      },
      ...(raw.reviews || []).slice(0, 2).map((r) => ({
        productId: product._id,
        authorName: r.reviewerName,
        rating: Math.max(3, r.rating),
        title: r.rating >= 4 ? 'Exceeded expectations' : 'Solid daily pair',
        comment: r.comment,
        verifiedPurchase: true,
      })),
    ];
    await ReviewModel.insertMany(reviewDocs);

    createdProducts.push({
      _id: product._id,
      slug: product.slug,
      title: product.title,
      pricePaisa: product.pricePaisa,
      images: product.images,
      variants: insertedVariants.map((v) => ({
        _id: v._id,
        sku: v.sku,
        colorName: v.colorName,
        sizeEu: v.sizeEu,
        stock: v.stock,
      })),
    });
  }

  // 4. Seed Discounts (including one intentionally expired code for edge-case testing)
  await DiscountModel.insertMany([
    {
      code: 'TRAK10',
      description: '10% exhibition welcome privilege on orders above PKR 10,000',
      type: 'PERCENTAGE',
      value: 10,
      minOrderPaisa: pkrToPaisa(10000),
      maxDiscountPaisa: pkrToPaisa(4000),
      usageLimit: 200,
      usedCount: 14,
      expiresAt: new Date(Date.now() + 90 * 86400 * 1000),
      active: true,
    },
    {
      code: 'KARACHI500',
      description: 'PKR 500 instant studio credit on any pair',
      type: 'FIXED',
      value: pkrToPaisa(500),
      minOrderPaisa: pkrToPaisa(5000),
      maxDiscountPaisa: null,
      usageLimit: 500,
      usedCount: 28,
      expiresAt: new Date(Date.now() + 60 * 86400 * 1000),
      active: true,
    },
    {
      code: 'FREESHIP',
      description: 'Complimentary tracked courier delivery across Pakistan',
      type: 'FREE_SHIPPING',
      value: 0,
      minOrderPaisa: 0,
      maxDiscountPaisa: null,
      usageLimit: null,
      usedCount: 9,
      expiresAt: new Date(Date.now() + 90 * 86400 * 1000),
      active: true,
    },
    {
      code: 'EXPIRED20',
      description: 'Past launch capsule code (kept expired for validation testing)',
      type: 'PERCENTAGE',
      value: 20,
      minOrderPaisa: 0,
      maxDiscountPaisa: null,
      usageLimit: 50,
      usedCount: 50,
      expiresAt: new Date(Date.now() - 5 * 86400 * 1000),
      active: true,
    },
    {
      code: 'DROP15',
      description: 'Strictly usage-limited capsule credit (15 total redemptions)',
      type: 'PERCENTAGE',
      value: 15,
      minOrderPaisa: pkrToPaisa(12000),
      maxDiscountPaisa: pkrToPaisa(4500),
      usageLimit: 15,
      usedCount: 14,
      expiresAt: new Date(Date.now() + 30 * 86400 * 1000),
      active: true,
    },
  ]);

  // 5. Seed Historical Orders across the last 90 days for Admin Charts & Tracking
  const demoOrdersSpec: Array<{
    orderNumber: string;
    user: typeof ayesha;
    city: string;
    province: string;
    area: string;
    productIdx: number;
    daysAgo: number;
    paymentMethod: PaymentMethod;
    paymentStatus: PaymentStatus;
    fulfillmentStatus: FulfillmentStatus;
  }> = [
    {
      orderNumber: 'TRK-2026-1001',
      user: ayesha,
      city: 'Karachi',
      province: 'Sindh',
      area: 'Block 4, Clifton',
      productIdx: 0,
      daysAgo: 8,
      paymentMethod: 'CARD_TEST' as const,
      paymentStatus: 'PAID' as const,
      fulfillmentStatus: 'DELIVERED' as const,
    },
    {
      orderNumber: 'TRK-2026-1002',
      user: bilal,
      city: 'Lahore',
      province: 'Punjab',
      area: 'Gulberg III',
      productIdx: 2,
      daysAgo: 5,
      paymentMethod: 'COD' as const,
      paymentStatus: 'PAID' as const,
      fulfillmentStatus: 'SHIPPED' as const,
    },
    {
      orderNumber: 'TRK-2026-1003',
      user: ayesha,
      city: 'Islamabad',
      province: 'Islamabad Capital Territory',
      area: 'Sector F-7/2',
      productIdx: 4,
      daysAgo: 3,
      paymentMethod: 'BANK_TRANSFER' as const,
      paymentStatus: 'PENDING' as const,
      fulfillmentStatus: 'CONFIRMED' as const,
    },
    {
      orderNumber: 'TRK-2026-1004',
      user: bilal,
      city: 'Lahore',
      province: 'Punjab',
      area: 'DHA Phase 5',
      productIdx: 6,
      daysAgo: 1,
      paymentMethod: 'CARD_TEST' as const,
      paymentStatus: 'PAID' as const,
      fulfillmentStatus: 'PACKED' as const,
    },
    {
      orderNumber: 'TRK-2026-1005',
      user: ayesha,
      city: 'Karachi',
      province: 'Sindh',
      area: 'PECHS Block 6',
      productIdx: 3,
      daysAgo: 0,
      paymentMethod: 'COD' as const,
      paymentStatus: 'PENDING' as const,
      fulfillmentStatus: 'PENDING' as const,
    },
  ];

  const cityRotation = [
    { city: 'Karachi', province: 'Sindh', area: 'DHA Phase 6' },
    { city: 'Lahore', province: 'Punjab', area: 'Model Town' },
    { city: 'Islamabad', province: 'Islamabad Capital Territory', area: 'Sector F-10/3' },
    { city: 'Rawalpindi', province: 'Punjab', area: 'Bahria Town Phase 4' },
    { city: 'Faisalabad', province: 'Punjab', area: 'Peoples Colony No. 1' },
    { city: 'Multan', province: 'Punjab', area: 'Cantt Boulevard' },
    { city: 'Peshawar', province: 'Khyber Pakhtunkhwa', area: 'Hayatabad Phase 3' },
  ];

  for (let idx = 6; idx <= 45; idx++) {
    const loc = cityRotation[idx % cityRotation.length]!;
    const daysAgo = Math.min(89, idx * 2);
    const paymentMethod =
      idx % 3 === 0 ? ('CARD_TEST' as const) : idx % 3 === 1 ? ('COD' as const) : ('BANK_TRANSFER' as const);
    const fulfillmentStatus =
      daysAgo > 12
        ? idx % 11 === 0
          ? ('CANCELLED' as const)
          : ('DELIVERED' as const)
        : idx % 2 === 0
          ? ('SHIPPED' as const)
          : ('CONFIRMED' as const);
    const paymentStatus =
      fulfillmentStatus === 'CANCELLED'
        ? ('REFUNDED' as const)
        : fulfillmentStatus === 'DELIVERED' || paymentMethod === 'CARD_TEST'
          ? ('PAID' as const)
          : ('PENDING' as const);

    demoOrdersSpec.push({
      orderNumber: `TRK-2026-${1000 + idx}`,
      user: idx % 2 === 0 ? ayesha : bilal,
      city: loc.city,
      province: loc.province,
      area: loc.area,
      productIdx: idx % createdProducts.length,
      daysAgo,
      paymentMethod,
      paymentStatus,
      fulfillmentStatus,
    });
  }

  for (const spec of demoOrdersSpec) {
    const prod = createdProducts[spec.productIdx] ?? createdProducts[0];
    if (!prod) continue;
    const variant = prod.variants[1] ?? prod.variants[0];
    if (!variant) continue;
    const createdAt = new Date(Date.now() - spec.daysAgo * 86400 * 1000);
    const trackingNumber = generateTrackingNumber();
    const order = await OrderModel.create({
      orderNumber: spec.orderNumber,
      userId: spec.user._id,
      guestEmail: spec.user.email,
      shippingAddress: {
        fullName: spec.user.name,
        phone: spec.user.phone || '+923001234567',
        province: spec.province,
        city: spec.city,
        area: spec.area,
        landmark: 'Main Boulevard Studio Gate',
        postalCode: '75600',
      },
      items: [
        {
          productId: prod._id,
          productSlug: prod.slug,
          title: prod.title,
          variantSku: variant.sku,
          colorName: variant.colorName,
          sizeEu: variant.sizeEu,
          image: prod.images[0],
          unitPricePaisa: prod.pricePaisa,
          quantity: 1,
          lineTotalPaisa: prod.pricePaisa,
        },
      ],
      subtotalPaisa: prod.pricePaisa,
      discountPaisa: 0,
      shippingPaisa: 0,
      totalPaisa: prod.pricePaisa,
      paymentMethod: spec.paymentMethod,
      paymentStatus: spec.paymentStatus,
      fulfillmentStatus: spec.fulfillmentStatus,
      idempotencyKey: `seed-${spec.orderNumber}`,
      trackingNumber,
      createdAt,
      updatedAt: createdAt,
    });

    await PaymentModel.create({
      orderId: order._id,
      orderNumber: spec.orderNumber,
      method: spec.paymentMethod,
      status: spec.paymentStatus,
      amountPaisa: prod.pricePaisa,
      idempotencyKey: `seed-pay-${spec.orderNumber}`,
      transactionRef: `TXN-SEED-${spec.orderNumber.slice(-4)}`,
      webhookEvents: [],
    });

    await ShipmentModel.create({
      orderId: order._id,
      orderNumber: spec.orderNumber,
      trackingNumber,
      courierName: spec.city === 'Karachi' ? 'TRAK Express Courier' : 'TCS Overland Mock',
      city: spec.city,
      etaDays: '2–3 business days',
      ratePaisa: 0,
      timeline: buildInitialShipmentTimeline(spec.city),
    });
  }

  // 6. Seed Wishlists & CMS & Audit Logs
  const firstWishlistProd = createdProducts[0];
  const secondWishlistProd = createdProducts[4] ?? createdProducts[1];
  const thirdWishlistProd = createdProducts[2] ?? createdProducts[0];
  if (firstWishlistProd && secondWishlistProd) {
    await WishlistModel.create([
      {
        userId: ayesha._id,
        productIds: [firstWishlistProd._id, secondWishlistProd._id],
      },
      {
        userId: bilal._id,
        productIds: [thirdWishlistProd ? thirdWishlistProd._id : firstWishlistProd._id],
      },
    ]);
  }

  await StoreSettingsModel.create({
    key: 'global',
    storeName: 'TRAK Footwear Atelier',
    supportEmail: 'support@trak.demo',
    supportPhone: '+923001234567',
    demoBannerText: 'Demo project, no real orders or payments',
    freeShippingThresholdPaisa: FREE_SHIPPING_THRESHOLD_PAISA,
    defaultLowStockThreshold: 4,
    cityRates: PAKISTAN_CITY_RATES.map((c) => ({ ...c })),
  });

  await CmsContentModel.create({
    key: 'global',
    announcementText:
      'Complimentary nationwide courier on orders over PKR 15,000 · Use TRAK10 for 10% off · Demo portfolio store',
    announcementLink: '/shop',
    announcementStatus: 'PUBLISHED',
    heroEyebrow: 'Edition 01 · Architectural Footwear',
    heroHeadline: 'Engineered for concrete mileage. Told through craft.',
    heroSubheadline:
      'Every TRAK silhouette pairs supercritical studio cushioning with honest, small-batch materials—designed as a living exhibition.',
    heroCtaLabel: 'Explore Exhibition',
    heroCtaHref: '/shop',
    banners: [
      {
        id: 'banner-monolith-drop',
        title: 'Monolith Drops · Edition 01',
        subtitle: 'Numbered leather and gum-rubber pairs with live batch stock.',
        image: '/images/editorial/drop-monolith-runner.jpg',
        href: '/drops',
        placement: 'DROPS_HERO',
        status: 'PUBLISHED',
      },
      {
        id: 'banner-kinetic-shop',
        title: 'Kinetic Asphalt Road Lab',
        subtitle: 'Engineered for Karachi & Lahore urban tarmac.',
        image: '/images/editorial/hero-kinetic-asphalt.jpg',
        href: '/shop?collection=kinetic-asphalt',
        placement: 'SHOP_HEADER',
        status: 'PUBLISHED',
      },
    ],
    homepageSections: [
      { id: 'sec-hero', key: 'hero', title: 'Editorial Hero Exhibition', visible: true, status: 'PUBLISHED' },
      { id: 'sec-drops', key: 'featured-drops', title: 'Featured Limited Drops', visible: true, status: 'PUBLISHED' },
      { id: 'sec-collections', key: 'collections', title: 'Curated Collections', visible: true, status: 'PUBLISHED' },
      { id: 'sec-journal', key: 'journal', title: 'Atelier Field Notes', visible: true, status: 'PUBLISHED' },
      { id: 'sec-faq', key: 'faqs', title: 'Sizing & Demo FAQ', visible: true, status: 'PUBLISHED' },
    ],
    faqs: [
      {
        category: 'Demo Notice',
        question: 'Is TRAK a real store or a portfolio demonstration?',
        answer:
          'TRAK is a portfolio engineering showcase. No real products are sold, no real card details are collected, and all payments and shipments are simulated.',
      },
      {
        category: 'Sizing',
        question: 'How do TRAK EU sizes convert to UK and US footwear sizes?',
        answer:
          'TRAK runs true to standard EU sizing (37–45). You can toggle EU, UK, US, and centimeter foot-length equivalents directly inside our Size Guide and every product page.',
      },
      {
        category: 'Shipping',
        question: 'How are Pakistani delivery rates calculated?',
        answer:
          'Orders over PKR 15,000 ship free nationwide. Below PKR 15,000, simulated courier rates apply by city: PKR 250 for Karachi, PKR 350 for Lahore/Islamabad/Rawalpindi, and PKR 400–550 for other cities.',
      },
      {
        category: 'Payments',
        question: 'Which simulated payment methods are supported?',
        answer:
          'Checkout supports Cash on Delivery (COD), Card (test mode with instant success or failure simulation), and Bank Transfer with proof upload.',
      },
      {
        category: 'Returns',
        question: 'What is the demo exchange and return policy?',
        answer:
          'In our storefront policy model, unworn pairs qualify for a 14-day size exchange or store credit within Pakistan.',
      },
    ],
    journalArticles: [
      {
        slug: 'clifton-dawn-mileage-notes',
        title: 'Clifton Dawn: Designing a Sole for Coastal Concrete',
        excerpt:
          'How morning humidity, salt air, and rough aggregate along Karachi’s waterfront shaped our dual-density EVA geometry.',
        coverImage: '/images/editorial/journal-karachi-run.jpg',
        author: 'Zainab Raza · Lead Footwear Architect',
        publishedAt: '2026-11-18',
        readMinutes: 4,
        tags: ['Field Notes', 'Karachi', 'Materials'],
        body: [
          'Running along the Arabian Sea at 5:45 AM exposes every flaw in a midsole compound. Salt mist settles on concrete promenades while ambient temperatures stay high enough to soften standard single-density foams prematurely.',
          'For our Kinetic Asphalt series, we paired a firmer perimeter EVA carrier with a nitrogen-infused heel pod. The outer wall resists lateral collapse on cambered pavement, while the core absorbs sharp heel impacts.',
          'Rather than coating the upper in heavy synthetic leather, we engineered an open-cell jacquard weave paired with brushed microfiber overlays only at high-tension lace eyelets.',
        ],
      },
      {
        slug: 'inside-the-last-atelier',
        title: 'Inside the Last: Why 2mm in the Toe Box Changes Everything',
        excerpt:
          'Notes from our pattern bench on anatomical forefoot splay, sidewall stitching, and resisting disposable shoe construction.',
        coverImage: '/images/editorial/editorial-craft-atelier.jpg',
        author: 'Saad Qureshi · Pattern Studio',
        publishedAt: '2026-10-29',
        readMinutes: 5,
        tags: ['Atelier', 'Construction', 'Ergonomics'],
        body: [
          'Most mass-market sneakers taper aggressively at the fourth and fifth metatarsals purely for shelf silhouette. After four hours of standing or walking, that taper forces the forefoot into tension.',
          'Every TRAK last widens by 2mm across the lateral ball while maintaining a locked, sculpted heel pocket. The result looks razor-clean in profile while letting your toes stabilize naturally.',
          'We pair that geometry with 360-degree cupsole stitching rather than relying solely on heat-activated adhesives that fail in humid summers.',
        ],
      },
      {
        slug: 'monolith-series-material-ledger',
        title: 'Material Ledger: Sourcing Full-Grain Hides & Gum Outsoles',
        excerpt:
          'A transparent look at leather weight, stitch density, and why we inspect every numbered drop pair before boxing.',
        coverImage: '/images/editorial/drop-monolith-runner.jpg',
        author: 'TRAK Editorial Desk',
        publishedAt: '2026-10-12',
        readMinutes: 3,
        tags: ['Materials', 'Transparency'],
        body: [
          'We treat every shoe component as an architectural specification rather than marketing copy. Full-grain cowhide overlays measure 1.4mm to 1.6mm for structured crease recovery.',
          'Natural gum-rubber cupsoles deliver superior dry-concrete grip compared to blown-foam outsoles that glaze smooth within two months.',
        ],
      },
    ],
  });

  await AuditLogModel.create([
    {
      actorId: String(ownerUser._id),
      actorEmail: ownerUser.email,
      actorRole: ownerUser.role,
      action: 'SEED_DATABASE',
      resourceType: 'SYSTEM',
      resourceId: 'initial-seed',
      details: { products: createdProducts.length, collections: collections.length },
    },
    {
      actorId: String(orderMgrUser._id),
      actorEmail: orderMgrUser.email,
      actorRole: orderMgrUser.role,
      action: 'ORDER_STATUS_UPDATED',
      resourceType: 'ORDER',
      resourceId: 'TRK-2026-1002',
      details: { from: 'PACKED', to: 'SHIPPED' },
    },
    {
      actorId: String(demoAdminUser._id),
      actorEmail: demoAdminUser.email,
      actorRole: demoAdminUser.role,
      action: 'DEMO_ACCOUNT_READY',
      resourceType: 'AUTH',
      resourceId: 'demo-admin',
      details: { role: 'DEMO_ADMIN' },
    },
  ]);

  logger.info('TRAK database seeded successfully', {
    products: createdProducts.length,
    orders: demoOrdersSpec.length,
  });

  return {
    products: createdProducts.length,
    variants: await VariantModel.countDocuments(),
    orders: demoOrdersSpec.length,
  };
}

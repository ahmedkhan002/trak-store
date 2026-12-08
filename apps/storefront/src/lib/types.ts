export interface VariantDTO {
  id: string;
  sku: string;
  colorName: string;
  colorHex: string;
  sizeEu: number;
  stock: number;
  lowStockThreshold: number;
}

export interface ProductDTO {
  id: string;
  title: string;
  slug: string;
  subtitle: string;
  description: string;
  category: string;
  collectionSlug: string;
  tags: string[];
  pricePaisa: number;
  compareAtPricePaisa: number | null;
  images: string[];
  status: string;
  isNewArrival: boolean;
  isFeatured: boolean;
  dropEndsAt: string | null;
  ratingAverage: number;
  reviewCount: number;
  totalStock?: number;
  hasLowStock?: boolean;
  variants?: VariantDTO[];
  story: {
    kicker: string;
    origin: string;
    inspiration: string;
    materials: string[];
    construction: string;
    designDetails: string[];
  };
  seo?: {
    metaTitle?: string;
    metaDescription?: string;
    ogImage?: string;
  };
}

export interface CollectionDTO {
  id: string;
  slug: string;
  title: string;
  subtitle: string;
  story: string;
  heroImage: string;
  isDrop: boolean;
  dropEndsAt: string | null;
}

export interface ReviewDTO {
  id: string;
  authorName: string;
  rating: number;
  title: string;
  comment: string;
  verifiedPurchase: boolean;
  createdAt: string;
}

export interface CmsContentDTO {
  announcementText: string;
  announcementLink: string;
  heroEyebrow: string;
  heroHeadline: string;
  heroSubheadline: string;
  heroCtaLabel: string;
  heroCtaHref: string;
  faqs: Array<{ question: string; answer: string; category: string }>;
  journalArticles: Array<{
    slug: string;
    title: string;
    excerpt: string;
    body: string[];
    coverImage: string;
    author: string;
    publishedAt: string;
    readMinutes: number;
    tags: string[];
  }>;
}

export interface CartItemState {
  productId: string;
  slug: string;
  title: string;
  image: string;
  variantSku: string;
  colorName: string;
  sizeEu: number;
  unitPricePaisa: number;
  quantity: number;
  availableStock: number;
}

export interface CustomerUser {
  id: string;
  name: string;
  email: string;
  phone?: string;
  role: string;
  savedAddresses: Array<{
    _id?: string;
    label: string;
    fullName: string;
    phone: string;
    province: string;
    city: string;
    area: string;
    landmark?: string;
    postalCode?: string;
    isDefault: boolean;
  }>;
}

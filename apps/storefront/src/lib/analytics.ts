declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
  }
}

export const GA_MEASUREMENT_ID = process.env.NEXT_PUBLIC_GA_ID?.trim() || '';

function emitEvent(eventName: string, params: Record<string, unknown>) {
  if (!GA_MEASUREMENT_ID || typeof window === 'undefined' || typeof window.gtag !== 'function') {
    return;
  }
  window.gtag('event', eventName, params);
}

export function trackViewItem(item: {
  id: string;
  title: string;
  category?: string;
  pricePaisa: number;
}) {
  emitEvent('view_item', {
    currency: 'PKR',
    value: Math.round(item.pricePaisa / 100),
    items: [
      {
        item_id: item.id,
        item_name: item.title,
        item_category: item.category || 'footwear',
        price: Math.round(item.pricePaisa / 100),
      },
    ],
  });
}

export function trackAddToCart(item: {
  sku: string;
  title: string;
  sizeEu: number;
  pricePaisa: number;
  quantity: number;
}) {
  emitEvent('add_to_cart', {
    currency: 'PKR',
    value: Math.round((item.pricePaisa * item.quantity) / 100),
    items: [
      {
        item_id: item.sku,
        item_name: item.title,
        item_variant: `EU ${item.sizeEu}`,
        price: Math.round(item.pricePaisa / 100),
        quantity: item.quantity,
      },
    ],
  });
}

export function trackRemoveFromCart(item: {
  sku: string;
  title: string;
  pricePaisa: number;
  quantity: number;
}) {
  emitEvent('remove_from_cart', {
    currency: 'PKR',
    value: Math.round((item.pricePaisa * item.quantity) / 100),
    items: [
      {
        item_id: item.sku,
        item_name: item.title,
        price: Math.round(item.pricePaisa / 100),
        quantity: item.quantity,
      },
    ],
  });
}

export function trackBeginCheckout(totalPaisa: number, itemCount: number) {
  emitEvent('begin_checkout', {
    currency: 'PKR',
    value: Math.round(totalPaisa / 100),
    item_count: itemCount,
  });
}

export function trackPurchase(orderNumber: string, totalPaisa: number, paymentMethod: string) {
  emitEvent('purchase', {
    transaction_id: orderNumber,
    currency: 'PKR',
    value: Math.round(totalPaisa / 100),
    payment_type: paymentMethod,
  });
}

export function trackSearch(searchTerm: string) {
  if (!searchTerm.trim()) return;
  emitEvent('search', { search_term: searchTerm.trim() });
}

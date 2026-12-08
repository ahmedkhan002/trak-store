export const openApiSpec = {
  openapi: '3.0.3',
  info: {
    title: 'TRAK Commerce API v1',
    version: '1.0.0',
    description:
      'REST API for the TRAK Footwear Exhibition Storefront and Admin Portal. All monetary values use integer PKR paisa.',
  },
  servers: [{ url: '/api/v1' }],
  paths: {
    '/health': {
      get: { summary: 'Health check', responses: { '200': { description: 'OK' } } },
    },
    '/products': {
      get: {
        summary: 'List published products with variant filters & pagination',
        parameters: [
          { name: 'q', in: 'query', schema: { type: 'string' } },
          { name: 'category', in: 'query', schema: { type: 'string' } },
          { name: 'collection', in: 'query', schema: { type: 'string' } },
          { name: 'size', in: 'query', schema: { type: 'integer' } },
          { name: 'sort', in: 'query', schema: { type: 'string' } },
        ],
        responses: { '200': { description: 'Paginated catalog response' } },
      },
    },
    '/products/{slug}': {
      get: {
        summary: 'Get product detail, story, variants, and reviews',
        parameters: [{ name: 'slug', in: 'path', required: true, schema: { type: 'string' } }],
        responses: { '200': { description: 'Product detail' }, '404': { description: 'Not found' } },
      },
    },
    '/checkout': {
      post: {
        summary: 'Create order atomically with idempotency and stock locking',
        responses: { '201': { description: 'Order created' }, '409': { description: 'Out of stock' } },
      },
    },
    '/payments/webhook': {
      post: {
        summary: 'Simulated HMAC-SHA256 payment webhook receiver',
        responses: { '200': { description: 'Processed or deduplicated' } },
      },
    },
    '/orders/track/{orderNumber}': {
      get: {
        summary: 'Public courier tracking timeline lookup',
        parameters: [{ name: 'orderNumber', in: 'path', required: true, schema: { type: 'string' } }],
        responses: { '200': { description: 'Tracking details' } },
      },
    },
    '/admin/dashboard': {
      get: {
        summary: 'Admin KPI metrics, best sellers, and low-stock alerts',
        responses: { '200': { description: 'Dashboard data' } },
      },
    },
  },
};

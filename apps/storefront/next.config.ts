import { createRequire } from 'node:module';
import type { NextConfig } from 'next';

const require = createRequire(import.meta.url);

const internalApi = (process.env.API_INTERNAL_URL || 'http://127.0.0.1:4000/api/v1').replace(
  /\/api\/v1$/,
  ''
);

const nextConfig: NextConfig = {
  output: process.env.DOCKER_BUILD === '1' ? 'standalone' : undefined,
  transpilePackages: ['@trak/shared'],
  htmlLimitedBots: /.*/,
  images: {
    formats: ['image/avif', 'image/webp'],
    remotePatterns: [
      { protocol: 'https', hostname: 'res.cloudinary.com' },
    ],
  },
  async redirects() {
    return [
      {
        source: '/product/:slug',
        destination: '/products/:slug',
        permanent: true,
      },
      {
        source: '/products/trak-karachi-apex',
        destination: '/products/trak-karachi-apex-high',
        permanent: true,
      },
      {
        source: '/shop/all',
        destination: '/shop',
        permanent: true,
      },
    ];
  },
  async rewrites() {
    return [
      {
        source: '/api/v1/:path*',
        destination: `${internalApi}/api/v1/:path*`,
      },
      {
        source: '/uploads/:path*',
        destination: `${internalApi}/uploads/:path*`,
      },
    ];
  },
};

const exportedConfig: NextConfig =
  process.env.ANALYZE === 'true'
    ? (require('@next/bundle-analyzer')({ enabled: true }) as (c: NextConfig) => NextConfig)(nextConfig)
    : nextConfig;

export default exportedConfig;

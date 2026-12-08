import type { NextConfig } from 'next';

const internalApi = (process.env.ADMIN_API_INTERNAL_URL || 'http://127.0.0.1:4000/api/v1').replace(
  /\/api\/v1$/,
  ''
);

const basePath = process.env.NEXT_PUBLIC_ADMIN_BASE_PATH ?? '/admin';

const nextConfig: NextConfig = {
  output: process.env.DOCKER_BUILD === '1' ? 'standalone' : undefined,
  basePath: basePath || undefined,
  transpilePackages: ['@trak/shared'],
  images: {
    unoptimized: true,
  },
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-Robots-Tag', value: 'noindex, nofollow, noarchive' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
        ],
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

export default nextConfig;

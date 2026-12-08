import crypto from 'node:crypto';
import dotenv from 'dotenv';

dotenv.config({ path: '../../.env' });
dotenv.config();

const runtimeSecrets = {
  jwtAccess: crypto.randomBytes(32).toString('hex'),
  jwtRefresh: crypto.randomBytes(32).toString('hex'),
  adminJwtAccess: crypto.randomBytes(32).toString('hex'),
  adminJwtRefresh: crypto.randomBytes(32).toString('hex'),
  webhookHmac: crypto.randomBytes(32).toString('hex'),
};

export const env = {
  port: Number(process.env.PORT || 4000),
  nodeEnv: process.env.NODE_ENV || 'development',
  isProd: process.env.NODE_ENV === 'production',
  mongodbUri: process.env.MONGODB_URI || '',
  useInMemoryDb:
    process.env.MONGODB_USE_IN_MEMORY === 'true' ||
    Boolean(process.env.VITEST && !process.env.TEST_MONGODB_URI) ||
    !process.env.MONGODB_URI,
  jwtAccessSecret: process.env.JWT_ACCESS_SECRET || runtimeSecrets.jwtAccess,
  jwtRefreshSecret: process.env.JWT_REFRESH_SECRET || runtimeSecrets.jwtRefresh,
  adminJwtAccessSecret:
    process.env.ADMIN_JWT_ACCESS_SECRET || runtimeSecrets.adminJwtAccess,
  adminJwtRefreshSecret:
    process.env.ADMIN_JWT_REFRESH_SECRET || runtimeSecrets.adminJwtRefresh,
  webhookHmacSecret: process.env.WEBHOOK_HMAC_SECRET || runtimeSecrets.webhookHmac,
  corsAllowedOrigins: (
    process.env.CORS_ALLOWED_ORIGINS ||
    'http://localhost:3000,http://localhost:3001,http://localhost:3002,http://127.0.0.1:3000,http://127.0.0.1:3001,http://127.0.0.1:3002'
  )
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
  upstashUrl: process.env.UPSTASH_REDIS_REST_URL || '',
  upstashToken: process.env.UPSTASH_REDIS_REST_TOKEN || '',
  cloudinaryCloudName: process.env.CLOUDINARY_CLOUD_NAME || '',
  cloudinaryApiKey: process.env.CLOUDINARY_API_KEY || '',
  cloudinaryApiSecret: process.env.CLOUDINARY_API_SECRET || '',
  smtpHost: process.env.SMTP_HOST || '',
  smtpPort: Number(process.env.SMTP_PORT || 587),
  smtpUser: process.env.SMTP_USER || '',
  smtpPass: process.env.SMTP_PASS || '',
  emailFrom: process.env.EMAIL_FROM || 'TRAK Atelier <no-reply@trak.demo>',
  storefrontInternalUrl:
    process.env.STOREFRONT_INTERNAL_URL || 'http://127.0.0.1:3001',
  revalidateSecret:
    process.env.REVALIDATE_SECRET || 'trak-internal-revalidate-secret',
};

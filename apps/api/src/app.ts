import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import compression from 'compression';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import mongoSanitize from 'express-mongo-sanitize';
import helmet from 'helmet';
import mongoose from 'mongoose';
import swaggerUi from 'swagger-ui-express';
import { cache } from './config/cache.js';
import { env } from './config/env.js';
import { logger } from './config/logger.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { adminRouter } from './routes/v1/admin.js';
import { authRouter } from './routes/v1/auth.js';
import { catalogRouter } from './routes/v1/catalog.js';
import { commerceRouter } from './routes/v1/commerce.js';
import { openApiSpec } from './routes/v1/openapi.js';

function resolveOpenApiYamlPath(): string {
  const currentDir = path.dirname(fileURLToPath(import.meta.url));
  const candidates = [
    path.resolve(currentDir, '../openapi.yaml'),
    path.resolve(currentDir, '../../openapi.yaml'),
    path.resolve(process.cwd(), 'openapi.yaml'),
    path.resolve(process.cwd(), 'apps/api/openapi.yaml'),
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }
  return candidates[0]!;
}

export function createApp() {
  const app = express();
  app.set('trust proxy', 1);
  app.set('etag', 'strong');

  // Request ID & structured access log
  app.use((req, res, next) => {
    const incomingId = req.headers['x-request-id'];
    const requestId =
      typeof incomingId === 'string' && incomingId.trim().length > 0
        ? incomingId.trim().slice(0, 64)
        : crypto.randomUUID();
    req.requestId = requestId;
    res.setHeader('X-Request-Id', requestId);

    const start = Date.now();
    res.on('finish', () => {
      logger.info('http_request', {
        requestId,
        method: req.method,
        path: req.originalUrl,
        status: res.statusCode,
        durationMs: Date.now() - start,
      });
    });
    next();
  });

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
      contentSecurityPolicy: false,
      hsts: { maxAge: 31536000, includeSubDomains: true },
      referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
      frameguard: { action: 'sameorigin' },
    })
  );

  app.use(
    cors({
      origin: (origin, cb) => {
        if (!origin) {
          cb(null, true);
          return;
        }
        if (env.corsAllowedOrigins.includes(origin) || !env.isProd) {
          cb(null, true);
          return;
        }
        cb(new Error('Origin not allowed by CORS'));
      },
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: [
        'Content-Type',
        'Authorization',
        'X-Requested-With',
        'X-Guest-Session',
        'X-Request-Id',
      ],
    })
  );

  app.use(compression());
  app.use(cookieParser());
  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: false, limit: '1mb' }));
  app.use(mongoSanitize());

  // Serve locally uploaded proof/product media cleanly
  app.use('/uploads', express.static(path.resolve(process.cwd(), 'uploads')));

  // Liveness & readiness endpoints
  const healthPayload = () => ({
    ok: mongoose.connection.readyState === 1,
    service: 'trak-api',
    version: '1.0.0',
    dbState: mongoose.connection.readyState === 1 ? 'connected' : 'disconnected',
    redis: cache.isRedisConfigured() ? 'upstash' : 'in-memory',
    timestamp: new Date().toISOString(),
  });

  app.get('/health', (_req, res) => {
    res.json(healthPayload());
  });
  app.get('/api/v1/health', (_req, res) => {
    res.json(healthPayload());
  });

  const readinessPayload = async () => {
    const dbReady = mongoose.connection.readyState === 1;
    const cacheReady = await cache.ping();
    return {
      ok: dbReady && cacheReady,
      service: 'trak-api',
      version: '1.0.0',
      checks: {
        mongodb: dbReady ? 'up' : 'down',
        cache: cache.isRedisConfigured() ? (cacheReady ? 'up' : 'down') : 'in-memory',
      },
      timestamp: new Date().toISOString(),
    };
  };

  app.get('/ready', async (_req, res) => {
    const payload = await readinessPayload();
    res.status(payload.ok ? 200 : 503).json(payload);
  });
  app.get('/api/v1/ready', async (_req, res) => {
    const payload = await readinessPayload();
    res.status(payload.ok ? 200 : 503).json(payload);
  });

  // Serve committed openapi.yaml + Swagger UI at both /docs and /api/v1/docs
  const openApiYamlPath = resolveOpenApiYamlPath();
  const sendOpenApiYaml = (_req: express.Request, res: express.Response) => {
    res.setHeader('Content-Type', 'text/yaml; charset=utf-8');
    res.sendFile(openApiYamlPath);
  };
  app.get('/openapi.yaml', sendOpenApiYaml);
  app.get('/api/v1/openapi.yaml', sendOpenApiYaml);
  app.get('/api/v1/openapi.json', (_req, res) => {
    res.json(openApiSpec);
  });

  const swaggerMiddleware = swaggerUi.setup(undefined, {
    customSiteTitle: 'TRAK API v1 Docs',
    swaggerOptions: {
      url: '/api/v1/openapi.yaml',
    },
  });
  app.use('/docs', swaggerUi.serve, swaggerMiddleware);
  app.use('/api/v1/docs', swaggerUi.serve, swaggerMiddleware);

  // Never cache private, auth, cart, checkout, or admin endpoints
  app.use(
    [
      '/api/v1/auth',
      '/api/v1/cart',
      '/api/v1/checkout',
      '/api/v1/orders',
      '/api/v1/wishlist',
      '/api/v1/admin',
    ],
    (_req, res, next) => {
      res.setHeader('Cache-Control', 'no-store');
      next();
    }
  );

  // Versioned API v1 Routes
  app.use('/api/v1', authRouter);
  app.use('/api/v1', catalogRouter);
  app.use('/api/v1', commerceRouter);
  app.use('/api/v1/admin', adminRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

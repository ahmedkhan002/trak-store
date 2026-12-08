import type { NextFunction, Request, Response } from 'express';
import { cache } from '../config/cache.js';
import { env } from '../config/env.js';
import { AppError } from './errorHandler.js';

export function rateLimit(options: {
  keyPrefix: string;
  windowSeconds: number;
  maxRequests: number;
  message?: string;
}) {
  return async (req: Request, res: Response, next: NextFunction) => {
    const ip =
      (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() ||
      req.ip ||
      'unknown';
    const key = `rl:${options.keyPrefix}:${ip}`;
    const count = await cache.incrementWindow(key, options.windowSeconds);
    res.setHeader('X-RateLimit-Limit', String(options.maxRequests));
    res.setHeader('X-RateLimit-Remaining', String(Math.max(0, options.maxRequests - count)));
    if (count > options.maxRequests) {
      next(
        new AppError(
          429,
          'RATE_LIMITED',
          options.message || 'Too many requests. Please wait briefly and try again.'
        )
      );
      return;
    }
    next();
  };
}

export function verifyCsrfForCookies(req: Request, _res: Response, next: NextFunction): void {
  const method = req.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') {
    next();
    return;
  }
  const origin = req.headers.origin;
  const referer = req.headers.referer;
  const host = (req.headers['x-forwarded-host'] as string) || req.headers.host;
  const requestedWith = req.headers['x-requested-with'];

  if (requestedWith === 'XMLHttpRequest' || requestedWith === 'trak-client') {
    next();
    return;
  }

  if (origin) {
    try {
      const originHost = new URL(origin).host;
      if (originHost === host || env.corsAllowedOrigins.includes(origin)) {
        next();
        return;
      }
    } catch {
      // fall through to reject
    }
    next(new AppError(403, 'CSRF_REJECTED', 'Cross-site request blocked'));
    return;
  }

  if (referer) {
    try {
      const refererUrl = new URL(referer);
      if (refererUrl.host === host || env.corsAllowedOrigins.includes(refererUrl.origin)) {
        next();
        return;
      }
    } catch {
      // fall through to reject
    }
    next(new AppError(403, 'CSRF_REJECTED', 'Cross-site referer blocked'));
    return;
  }

  next();
}

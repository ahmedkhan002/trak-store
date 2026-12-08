import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { hasPermission, type AdminPermission, type AdminRole } from '@trak/shared';
import { env } from '../config/env.js';
import { AppError } from './errorHandler.js';

export interface AuthTokenPayload {
  sub: string;
  email: string;
  role: string;
  scope: 'customer' | 'admin';
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthTokenPayload;
      requestId?: string;
    }
  }
}

export function hashToken(raw: string): string {
  return crypto.createHash('sha256').update(raw).digest('hex');
}

export function signCustomerTokens(payload: { sub: string; email: string }) {
  const accessToken = jwt.sign(
    { ...payload, role: 'CUSTOMER', scope: 'customer' },
    env.jwtAccessSecret,
    { expiresIn: '15m' }
  );
  const refreshToken = jwt.sign(
    { ...payload, role: 'CUSTOMER', scope: 'customer', jti: crypto.randomUUID() },
    env.jwtRefreshSecret,
    { expiresIn: '7d' }
  );
  return { accessToken, refreshToken };
}

export function signAdminTokens(payload: { sub: string; email: string; role: AdminRole }) {
  const accessToken = jwt.sign(
    { ...payload, scope: 'admin' },
    env.adminJwtAccessSecret,
    { expiresIn: '15m' }
  );
  const refreshToken = jwt.sign(
    { ...payload, scope: 'admin', jti: crypto.randomUUID() },
    env.adminJwtRefreshSecret,
    { expiresIn: '2d' }
  );
  return { accessToken, refreshToken };
}

export function getCookieOptions(req: Request, maxAgeMs: number, cookiePath = '/') {
  const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
  return {
    httpOnly: true,
    secure: isHttps,
    sameSite: isHttps ? ('none' as const) : ('lax' as const),
    maxAge: maxAgeMs,
    path: cookiePath,
  };
}

function extractBearer(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  return header.slice(7).trim();
}

export function optionalCustomerAuth(req: Request, _res: Response, next: NextFunction): void {
  const token = extractBearer(req);
  if (!token) {
    next();
    return;
  }
  try {
    const decoded = jwt.verify(token, env.jwtAccessSecret) as AuthTokenPayload;
    if (decoded.scope === 'customer') {
      req.user = decoded;
    }
  } catch {
    // ignore invalid optional token
  }
  next();
}

export function requireCustomerAuth(req: Request, _res: Response, next: NextFunction): void {
  const token = extractBearer(req);
  if (!token) {
    next(new AppError(401, 'UNAUTHORIZED', 'Authentication required'));
    return;
  }
  try {
    const decoded = jwt.verify(token, env.jwtAccessSecret) as AuthTokenPayload;
    if (decoded.scope !== 'customer') {
      next(new AppError(403, 'FORBIDDEN', 'Invalid token scope'));
      return;
    }
    req.user = decoded;
    next();
  } catch {
    next(new AppError(401, 'TOKEN_EXPIRED', 'Session expired. Please sign in again.'));
  }
}

export function requireAdminAuth(req: Request, _res: Response, next: NextFunction): void {
  const token = extractBearer(req);
  if (!token) {
    next(new AppError(401, 'ADMIN_UNAUTHORIZED', 'Admin authentication required'));
    return;
  }
  try {
    const decoded = jwt.verify(token, env.adminJwtAccessSecret) as AuthTokenPayload;
    if (decoded.scope !== 'admin') {
      next(new AppError(403, 'FORBIDDEN', 'Admin scope required'));
      return;
    }
    req.user = decoded;
    next();
  } catch {
    next(new AppError(401, 'ADMIN_TOKEN_EXPIRED', 'Admin session expired'));
  }
}

export function requirePermission(permission: AdminPermission) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user || req.user.scope !== 'admin') {
      next(new AppError(401, 'ADMIN_UNAUTHORIZED', 'Admin authentication required'));
      return;
    }
    const role = req.user.role as AdminRole;
    if (!hasPermission(role, permission)) {
      next(
        new AppError(
          403,
          'INSUFFICIENT_ROLE',
          `Role ${role} does not have permission ${permission}`
        )
      );
      return;
    }
    next();
  };
}

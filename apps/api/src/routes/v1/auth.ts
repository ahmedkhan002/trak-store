import { Router } from 'express';
import jwt from 'jsonwebtoken';
import { hash, verify } from '@node-rs/argon2';
import {
  ADMIN_ROLES,
  addressSchema,
  loginSchema,
  registerSchema,
  type AdminRole,
} from '@trak/shared';
import { env } from '../../config/env.js';
import {
  getCookieOptions,
  hashToken,
  requireAdminAuth,
  requireCustomerAuth,
  signAdminTokens,
  signCustomerTokens,
  type AuthTokenPayload,
} from '../../middleware/auth.js';
import { AppError, asyncHandler } from '../../middleware/errorHandler.js';
import { rateLimit, verifyCsrfForCookies } from '../../middleware/security.js';
import { validateBody } from '../../middleware/validate.js';
import { AuditLogModel, UserModel } from '../../models/index.js';

export const authRouter = Router();

const CUSTOMER_REFRESH_COOKIE = 'trak_refresh';
const CUSTOMER_COOKIE_PATH = '/api/v1/auth';
const ADMIN_REFRESH_COOKIE = 'trak_admin_refresh';
const ADMIN_COOKIE_PATH = '/api/v1/admin/auth';

const loginRateLimit = rateLimit({
  keyPrefix: 'login',
  windowSeconds: 60,
  maxRequests: 15,
  message: 'Too many login attempts. Please wait one minute.',
});

// --- Customer Auth ---

authRouter.post(
  '/auth/register',
  loginRateLimit,
  validateBody(registerSchema),
  asyncHandler(async (req, res) => {
    const { name, email, password, phone } = req.body;
    const existing = await UserModel.findOne({ email }).lean();
    if (existing) {
      throw new AppError(409, 'EMAIL_EXISTS', 'An account with this email already exists');
    }

    const passwordHash = await hash(password, { algorithm: 2 });
    const user = await UserModel.create({
      name,
      email,
      passwordHash,
      role: 'CUSTOMER',
      phone: phone || '',
    });

    const { accessToken, refreshToken } = signCustomerTokens({
      sub: String(user._id),
      email: user.email,
    });
    user.refreshTokenHashes = [hashToken(refreshToken)];
    await user.save();

    res.cookie(
      CUSTOMER_REFRESH_COOKIE,
      refreshToken,
      getCookieOptions(req, 7 * 86400 * 1000, CUSTOMER_COOKIE_PATH)
    );
    res.status(201).json({
      accessToken,
      user: {
        id: String(user._id),
        name: user.name,
        email: user.email,
        phone: user.phone,
        role: user.role,
        savedAddresses: user.savedAddresses,
      },
    });
  })
);

authRouter.post(
  '/auth/login',
  loginRateLimit,
  validateBody(loginSchema),
  asyncHandler(async (req, res) => {
    const { email, password } = req.body;
    const user = await UserModel.findOne({ email, role: 'CUSTOMER' });
    if (!user) {
      throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password');
    }
    const valid = await verify(user.passwordHash, password);
    if (!valid) {
      throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password');
    }

    const { accessToken, refreshToken } = signCustomerTokens({
      sub: String(user._id),
      email: user.email,
    });
    user.refreshTokenHashes = [...user.refreshTokenHashes.slice(-4), hashToken(refreshToken)];
    await user.save();

    res.cookie(
      CUSTOMER_REFRESH_COOKIE,
      refreshToken,
      getCookieOptions(req, 7 * 86400 * 1000, CUSTOMER_COOKIE_PATH)
    );
    res.json({
      accessToken,
      user: {
        id: String(user._id),
        name: user.name,
        email: user.email,
        phone: user.phone,
        role: user.role,
        savedAddresses: user.savedAddresses,
      },
    });
  })
);

authRouter.post(
  '/auth/refresh',
  verifyCsrfForCookies,
  asyncHandler(async (req, res) => {
    const raw = req.cookies?.[CUSTOMER_REFRESH_COOKIE] as string | undefined;
    if (!raw) {
      throw new AppError(401, 'NO_REFRESH_TOKEN', 'Session expired');
    }
    let decoded: AuthTokenPayload;
    try {
      decoded = jwt.verify(raw, env.jwtRefreshSecret) as AuthTokenPayload;
    } catch {
      throw new AppError(401, 'INVALID_REFRESH_TOKEN', 'Session expired');
    }

    const user = await UserModel.findById(decoded.sub);
    const tokenHash = hashToken(raw);
    if (!user) {
      throw new AppError(401, 'TOKEN_REVOKED', 'Session invalidated');
    }
    if (!user.refreshTokenHashes.includes(tokenHash)) {
      // Refresh token reuse detected -> revoke entire session family
      user.refreshTokenHashes = [];
      await user.save();
      throw new AppError(401, 'TOKEN_REVOKED', 'Session invalidated due to token reuse');
    }

    const { accessToken, refreshToken } = signCustomerTokens({
      sub: String(user._id),
      email: user.email,
    });
    user.refreshTokenHashes = [
      ...user.refreshTokenHashes.filter((h) => h !== tokenHash).slice(-4),
      hashToken(refreshToken),
    ];
    await user.save();

    res.cookie(
      CUSTOMER_REFRESH_COOKIE,
      refreshToken,
      getCookieOptions(req, 7 * 86400 * 1000, CUSTOMER_COOKIE_PATH)
    );
    res.json({
      accessToken,
      user: {
        id: String(user._id),
        name: user.name,
        email: user.email,
        phone: user.phone,
        role: user.role,
        savedAddresses: user.savedAddresses,
      },
    });
  })
);

authRouter.post(
  '/auth/logout',
  verifyCsrfForCookies,
  asyncHandler(async (req, res) => {
    const raw = req.cookies?.[CUSTOMER_REFRESH_COOKIE] as string | undefined;
    if (raw) {
      await UserModel.updateOne(
        { refreshTokenHashes: hashToken(raw) },
        { $pull: { refreshTokenHashes: hashToken(raw) } }
      );
    }
    res.clearCookie(CUSTOMER_REFRESH_COOKIE, { path: CUSTOMER_COOKIE_PATH });
    res.json({ ok: true });
  })
);

authRouter.get(
  '/auth/me',
  requireCustomerAuth,
  asyncHandler(async (req, res) => {
    const user = await UserModel.findById(req.user!.sub)
      .select('-passwordHash -refreshTokenHashes -notes')
      .lean();
    if (!user) throw new AppError(404, 'USER_NOT_FOUND', 'Account not found');
    res.json({
      user: {
        id: String(user._id),
        name: user.name,
        email: user.email,
        phone: user.phone,
        role: user.role,
        savedAddresses: user.savedAddresses,
      },
    });
  })
);

authRouter.post(
  '/auth/addresses',
  requireCustomerAuth,
  validateBody(addressSchema),
  asyncHandler(async (req, res) => {
    const user = await UserModel.findById(req.user!.sub);
    if (!user) throw new AppError(404, 'USER_NOT_FOUND', 'Account not found');
    user.savedAddresses.push({
      label: req.body.city,
      ...req.body,
      isDefault: user.savedAddresses.length === 0,
    });
    await user.save();
    res.status(201).json({ savedAddresses: user.savedAddresses });
  })
);

authRouter.delete(
  '/auth/addresses/:addressId',
  requireCustomerAuth,
  asyncHandler(async (req, res) => {
    const user = await UserModel.findById(req.user!.sub);
    if (!user) throw new AppError(404, 'USER_NOT_FOUND', 'Account not found');
    const beforeCount = user.savedAddresses.length;
    user.savedAddresses = user.savedAddresses.filter(
      (a) => String(a._id) !== req.params.addressId
    );
    if (user.savedAddresses.length === beforeCount) {
      throw new AppError(404, 'ADDRESS_NOT_FOUND', 'Saved address not found');
    }
    await user.save();
    res.json({ savedAddresses: user.savedAddresses });
  })
);

// --- Admin Auth (Isolated JWT secrets + RBAC) ---

authRouter.post(
  '/admin/auth/login',
  loginRateLimit,
  validateBody(loginSchema),
  asyncHandler(async (req, res) => {
    const { email, password } = req.body;
    const user = await UserModel.findOne({ email });
    if (!user || !ADMIN_ROLES.includes(user.role as AdminRole)) {
      throw new AppError(401, 'ADMIN_INVALID_CREDENTIALS', 'Invalid admin credentials');
    }
    if (user.isActive === false) {
      throw new AppError(403, 'ADMIN_ACCOUNT_DISABLED', 'Your admin account has been deactivated');
    }
    const valid = await verify(user.passwordHash, password);
    if (!valid) {
      throw new AppError(401, 'ADMIN_INVALID_CREDENTIALS', 'Invalid admin credentials');
    }

    const role = user.role as AdminRole;
    const { accessToken, refreshToken } = signAdminTokens({
      sub: String(user._id),
      email: user.email,
      role,
    });
    user.refreshTokenHashes = [...user.refreshTokenHashes.slice(-4), hashToken(refreshToken)];
    await user.save();

    await AuditLogModel.create({
      actorId: String(user._id),
      actorEmail: user.email,
      actorRole: role,
      action: 'ADMIN_LOGIN',
      resourceType: 'AUTH',
      resourceId: String(user._id),
    });

    res.cookie(
      ADMIN_REFRESH_COOKIE,
      refreshToken,
      getCookieOptions(req, 2 * 86400 * 1000, ADMIN_COOKIE_PATH)
    );
    res.json({
      accessToken,
      admin: {
        id: String(user._id),
        name: user.name,
        email: user.email,
        role,
      },
    });
  })
);

authRouter.post(
  '/admin/auth/demo-login',
  rateLimit({
    keyPrefix: 'demo_admin_login',
    windowSeconds: 60,
    maxRequests: 10,
    message: 'Demo login rate limit reached. Please wait briefly.',
  }),
  asyncHandler(async (req, res) => {
    const demoUser = await UserModel.findOne({ email: 'demo-admin@trak.demo' });
    if (!demoUser) {
      throw new AppError(404, 'DEMO_USER_MISSING', 'Demo admin account is not seeded');
    }
    const role = demoUser.role as AdminRole;
    const { accessToken, refreshToken } = signAdminTokens({
      sub: String(demoUser._id),
      email: demoUser.email,
      role,
    });
    demoUser.refreshTokenHashes = [
      ...demoUser.refreshTokenHashes.slice(-4),
      hashToken(refreshToken),
    ];
    await demoUser.save();

    res.cookie(
      ADMIN_REFRESH_COOKIE,
      refreshToken,
      getCookieOptions(req, 2 * 86400 * 1000, ADMIN_COOKIE_PATH)
    );
    res.json({
      accessToken,
      admin: {
        id: String(demoUser._id),
        name: demoUser.name,
        email: demoUser.email,
        role,
      },
    });
  })
);

authRouter.post(
  '/admin/auth/refresh',
  verifyCsrfForCookies,
  asyncHandler(async (req, res) => {
    const raw = req.cookies?.[ADMIN_REFRESH_COOKIE] as string | undefined;
    if (!raw) throw new AppError(401, 'ADMIN_NO_REFRESH', 'Admin session expired');
    let decoded: AuthTokenPayload;
    try {
      decoded = jwt.verify(raw, env.adminJwtRefreshSecret) as AuthTokenPayload;
    } catch {
      throw new AppError(401, 'ADMIN_INVALID_REFRESH', 'Admin session expired');
    }

    const user = await UserModel.findById(decoded.sub);
    const tokenHash = hashToken(raw);
    if (!user) {
      throw new AppError(401, 'ADMIN_TOKEN_REVOKED', 'Admin session invalidated');
    }
    if (!user.refreshTokenHashes.includes(tokenHash)) {
      user.refreshTokenHashes = [];
      await user.save();
      throw new AppError(401, 'ADMIN_TOKEN_REVOKED', 'Admin session invalidated due to token reuse');
    }
    if (user.isActive === false) {
      throw new AppError(403, 'ADMIN_ACCOUNT_DISABLED', 'Your admin account has been deactivated');
    }
    const role = user.role as AdminRole;
    const { accessToken, refreshToken } = signAdminTokens({
      sub: String(user._id),
      email: user.email,
      role,
    });
    user.refreshTokenHashes = [
      ...user.refreshTokenHashes.filter((h) => h !== tokenHash).slice(-4),
      hashToken(refreshToken),
    ];
    await user.save();

    res.cookie(
      ADMIN_REFRESH_COOKIE,
      refreshToken,
      getCookieOptions(req, 2 * 86400 * 1000, ADMIN_COOKIE_PATH)
    );
    res.json({
      accessToken,
      admin: {
        id: String(user._id),
        name: user.name,
        email: user.email,
        role,
      },
    });
  })
);

authRouter.post(
  '/admin/auth/logout',
  verifyCsrfForCookies,
  asyncHandler(async (req, res) => {
    const raw = req.cookies?.[ADMIN_REFRESH_COOKIE] as string | undefined;
    if (raw) {
      await UserModel.updateOne(
        { refreshTokenHashes: hashToken(raw) },
        { $pull: { refreshTokenHashes: hashToken(raw) } }
      );
    }
    res.clearCookie(ADMIN_REFRESH_COOKIE, { path: ADMIN_COOKIE_PATH });
    res.json({ ok: true });
  })
);

authRouter.get(
  '/admin/auth/me',
  requireAdminAuth,
  asyncHandler(async (req, res) => {
    const user = await UserModel.findById(req.user!.sub)
      .select('name email role isActive')
      .lean();
    if (!user) throw new AppError(404, 'ADMIN_NOT_FOUND', 'Admin user not found');
    if (user.isActive === false) {
      throw new AppError(403, 'ADMIN_ACCOUNT_DISABLED', 'Admin account deactivated');
    }
    res.json({
      admin: {
        id: String(user._id),
        name: user.name,
        email: user.email,
        role: user.role,
      },
    });
  })
);

import { Router, type Request, type Response } from 'express';
import { z } from 'zod';
import type { User } from '@prisma/client';
import * as auth from './auth.service.js';
import { validate } from '../../lib/validate.js';
import { authLimiter, codeLimiter } from '../../middleware/rateLimit.js';
import { requireAuth, me } from '../../middleware/auth.js';
import { issueCsrf, requireCsrf } from '../../middleware/csrf.js';
import { badRequest, unauthorized } from '../../lib/errors.js';
import { env } from '../../config/env.js';
import { prisma } from '../../lib/prisma.js';
import { captchaEnabled } from '../../middleware/captcha.js';

export const authRouter = Router();

const REFRESH_COOKIE = 'mt_rt';

const zPassword = z
  .string()
  .min(8, 'Şifre en az 8 karakter olmalı')
  .max(128)
  .regex(/[A-Za-zğüşıöçĞÜŞİÖÇ]/, 'Şifre en az bir harf içermeli')
  .regex(/\d/, 'Şifre en az bir rakam içermeli');

const zUsername = z
  .string()
  .min(3)
  .max(20)
  .regex(/^[a-zA-Z0-9_.]+$/, 'Kullanıcı adı yalnızca harf, rakam, _ ve . içerebilir');

const meta = (req: Request) => ({ ip: req.ip, userAgent: req.get('user-agent') });
const isWeb = (req: Request) => req.get('x-client') === 'web';

/** Kimliği doğrulanmış kullanıcının kendi (özel) profili */
export function toPrivateUser(u: User) {
  const { passwordHash: _p, failedLogins: _f, lockedUntil: _l, usernameLower: _u, ...rest } = u;
  return { ...rest, emailVerified: !!u.emailVerifiedAt, phoneVerified: !!u.phoneVerifiedAt };
}

function sendSession(req: Request, res: Response, status: number, r: { user: User; accessToken: string; refreshToken: string }) {
  if (isWeb(req)) {
    // Web: refresh token JS'in erişemeyeceği httpOnly cookie'de; CSRF token ayrı cookie'de.
    res.cookie(REFRESH_COOKIE, r.refreshToken, {
      httpOnly: true,
      secure: env.isProd,
      sameSite: 'strict',
      path: '/api/v1/auth',
      maxAge: env.JWT_REFRESH_TTL_DAYS * 86_400_000,
    });
    const csrfToken = issueCsrf(res);
    return res.status(status).json({ user: toPrivateUser(r.user), accessToken: r.accessToken, csrfToken });
  }
  res.status(status).json({ user: toPrivateUser(r.user), accessToken: r.accessToken, refreshToken: r.refreshToken });
}

/** Bot tuzağı: görünmez "website" alanı doldurulmuşsa istek bot kabul edilir. */
const honeypot = z.string().max(0, 'Geçersiz istek').optional();

authRouter.get('/config', (_req, res) => {
  res.json({ captcha: { enabled: captchaEnabled(), provider: env.CAPTCHA_PROVIDER, siteKey: env.CAPTCHA_SITE_KEY } });
});

authRouter.post(
  '/register',
  authLimiter,
  validate({
    body: z.object({
      username: zUsername,
      email: z.string().email().max(160),
      password: zPassword,
      displayName: z.string().trim().min(2).max(40).optional(),
      captchaToken: z.string().max(4096).optional(),
      acceptTerms: z.literal(true, { errorMap: () => ({ message: 'Kullanım koşullarını kabul etmelisiniz' }) }),
      website: honeypot,
    }),
  }),
  async (req, res) => {
    const r = await auth.register(req.valid!.body, meta(req));
    sendSession(req, res, 201, r);
  },
);

authRouter.post(
  '/login',
  authLimiter,
  validate({
    body: z.object({
      login: z.string().trim().min(3).max(160),
      password: z.string().min(1).max(128),
      captchaToken: z.string().max(4096).optional(),
      website: honeypot,
    }),
  }),
  async (req, res) => {
    const r = await auth.login(req.valid!.body, meta(req));
    sendSession(req, res, 200, r);
  },
);

authRouter.post('/refresh', authLimiter, async (req, res, next) => {
  const bodyToken = typeof req.body?.refreshToken === 'string' ? req.body.refreshToken : undefined;
  if (bodyToken) {
    const r = await auth.refresh(bodyToken, meta(req));
    return sendSession(req, res, 200, r);
  }
  // Cookie tabanlı yenileme CSRF korumalıdır
  requireCsrf(req, res, async (err?: unknown) => {
    try {
      if (err) return next(err);
      const cookieToken = req.cookies?.[REFRESH_COOKIE];
      if (!cookieToken) throw unauthorized('Oturum bulunamadı');
      const r = await auth.refresh(cookieToken, meta(req));
      sendSession(req, res, 200, r);
    } catch (e) {
      next(e);
    }
  });
});

authRouter.post('/logout', async (req, res) => {
  const token = (typeof req.body?.refreshToken === 'string' && req.body.refreshToken) || req.cookies?.[REFRESH_COOKIE];
  await auth.logout(token);
  res.clearCookie(REFRESH_COOKIE, { path: '/api/v1/auth' });
  res.json({ ok: true });
});

authRouter.post('/logout-all', requireAuth, async (req, res) => {
  await auth.logout(undefined, me(req).id, true);
  res.clearCookie(REFRESH_COOKIE, { path: '/api/v1/auth' });
  res.json({ ok: true });
});

authRouter.get('/me', requireAuth, async (req, res) => {
  const user = await prisma.user.findUniqueOrThrow({ where: { id: me(req).id } });
  res.json({ user: toPrivateUser(user) });
});

authRouter.post('/email/send', requireAuth, codeLimiter, async (req, res) => {
  res.json(await auth.sendVerificationCode(me(req).id, 'EMAIL'));
});

authRouter.post('/email/verify', requireAuth, validate({ body: z.object({ code: z.string().regex(/^\d{6}$/) }) }), async (req, res) => {
  await auth.verifyEmail(me(req).id, req.valid!.body.code);
  res.json({ ok: true });
});

authRouter.post(
  '/phone/send',
  requireAuth,
  codeLimiter,
  validate({ body: z.object({ phone: z.string().regex(/^\+[1-9]\d{7,14}$/, 'Telefon E.164 formatında olmalı (+905xxxxxxxxx)') }) }),
  async (req, res) => {
    res.json(await auth.requestPhoneVerification(me(req).id, req.valid!.body.phone));
  },
);

authRouter.post('/phone/verify', requireAuth, validate({ body: z.object({ code: z.string().regex(/^\d{6}$/) }) }), async (req, res) => {
  await auth.verifyPhone(me(req).id, req.valid!.body.code);
  res.json({ ok: true });
});

authRouter.post('/password/forgot', codeLimiter, validate({ body: z.object({ email: z.string().email() }) }), async (req, res) => {
  res.json(await auth.forgotPassword(req.valid!.body.email));
});

authRouter.post(
  '/password/reset',
  authLimiter,
  validate({ body: z.object({ email: z.string().email(), code: z.string().regex(/^\d{6}$/), password: zPassword }) }),
  async (req, res) => {
    const { email, code, password } = req.valid!.body;
    await auth.resetPassword(email, code, password);
    res.json({ ok: true });
  },
);

authRouter.post(
  '/password/change',
  requireAuth,
  authLimiter,
  validate({ body: z.object({ currentPassword: z.string().min(1), newPassword: zPassword }) }),
  async (req, res) => {
    const { currentPassword, newPassword } = req.valid!.body;
    if (currentPassword === newPassword) throw badRequest('Yeni şifre eskisiyle aynı olamaz');
    await auth.changePassword(me(req).id, currentPassword, newPassword);
    res.json({ ok: true });
  },
);

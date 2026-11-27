import type { NextFunction, Request, Response } from 'express';
import { randomToken, safeEqual } from '../lib/crypto.js';
import { forbidden } from '../lib/errors.js';
import { env } from '../config/env.js';

/**
 * CSRF koruması (double-submit cookie).
 * Mobil uygulama Bearer token kullandığı için CSRF'den etkilenmez.
 * Web istemcileri (admin paneli) refresh token'ı httpOnly cookie'de tutar; cookie kullanan
 * her durum değiştiren istek X-CSRF-Token başlığı ile csrf cookie'sini eşleştirmek zorundadır.
 */
export const CSRF_COOKIE = 'mt_csrf';

export function issueCsrf(res: Response): string {
  const token = randomToken(24);
  res.cookie(CSRF_COOKIE, token, {
    httpOnly: false, // istemci okuyup başlığa koyacak
    sameSite: 'strict',
    secure: env.isProd,
    path: '/',
  });
  return token;
}

export function requireCsrf(req: Request, _res: Response, next: NextFunction) {
  const cookie = req.cookies?.[CSRF_COOKIE];
  const header = req.get('x-csrf-token');
  if (!cookie || !header || !safeEqual(String(cookie), header)) {
    return next(forbidden('CSRF doğrulaması başarısız'));
  }
  next();
}

import type { NextFunction, Request, Response } from 'express';
import type { Role } from '@prisma/client';
import { verifyAccessToken } from '../lib/jwt.js';
import { forbidden, unauthorized } from '../lib/errors.js';
import { prisma } from '../lib/prisma.js';

function extractToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (header?.startsWith('Bearer ')) return header.slice(7).trim();
  return null;
}

/** Erişim token'ını doğrular. Yasaklı hesaplar her istekte (kısa süreli cache ile) kontrol edilir. */
const statusCache = new Map<string, { status: string; at: number }>();
const STATUS_TTL_MS = 30_000;

async function isBanned(userId: string): Promise<boolean> {
  const cached = statusCache.get(userId);
  if (cached && Date.now() - cached.at < STATUS_TTL_MS) return cached.status !== 'ACTIVE';
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { status: true } });
  const status = user?.status ?? 'BANNED';
  statusCache.set(userId, { status, at: Date.now() });
  if (statusCache.size > 50_000) statusCache.clear();
  return status !== 'ACTIVE';
}

export const invalidateUserStatus = (userId: string) => statusCache.delete(userId);

export async function requireAuth(req: Request, _res: Response, next: NextFunction) {
  const token = extractToken(req);
  if (!token) return next(unauthorized());
  try {
    const p = verifyAccessToken(token);
    if (await isBanned(p.sub)) return next(forbidden('Hesabınız askıya alınmış veya yasaklanmış'));
    req.user = { id: p.sub, role: p.role, username: p.username };
    next();
  } catch {
    next(unauthorized('Oturumunuzun süresi doldu'));
  }
}

export async function optionalAuth(req: Request, _res: Response, next: NextFunction) {
  const token = extractToken(req);
  if (!token) return next();
  try {
    const p = verifyAccessToken(token);
    req.user = { id: p.sub, role: p.role, username: p.username };
  } catch {
    /* anonim devam */
  }
  next();
}

export const requireRole =
  (...roles: Role[]) =>
  (req: Request, _res: Response, next: NextFunction) => {
    if (!req.user) return next(unauthorized());
    if (!roles.includes(req.user.role)) return next(forbidden());
    next();
  };

/** requireAuth sonrası kullanılır: kullanıcıyı garanti eder (TS için). */
export const me = (req: Request) => {
  if (!req.user) throw unauthorized();
  return req.user;
};

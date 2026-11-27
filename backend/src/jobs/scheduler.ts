import { prisma } from '../lib/prisma.js';
import { redis } from '../lib/redis.js';
import { logger } from '../lib/logger.js';
import { expireOffers } from '../modules/offers/offer.service.js';
import { notify } from '../modules/notifications/notification.service.js';

/**
 * Hafif zamanlayıcı. Birden fazla instance çalışıyorsa Redis kilidi ile görev tek yerde koşar.
 * Büyük ölçekte BullMQ gibi bir kuyruğa taşınabilir.
 */
async function withLock(name: string, ttlSec: number, fn: () => Promise<unknown>) {
  if (redis) {
    const ok = await redis.set(`lock:job:${name}`, '1', 'EX', ttlSec, 'NX');
    if (!ok) return;
  }
  try {
    await fn();
  } catch (err) {
    logger.error({ err, job: name }, 'Zamanlanmış görev hatası');
  }
}

export async function expireListings() {
  const rows = await prisma.listing.findMany({
    where: { status: 'ACTIVE', expiresAt: { lt: new Date() } },
    select: { id: true, sellerId: true, title: true, gameId: true },
    take: 500,
  });
  if (!rows.length) return 0;
  await prisma.listing.updateMany({ where: { id: { in: rows.map((r) => r.id) } }, data: { status: 'EXPIRED' } });
  for (const r of rows) {
    await prisma.game.update({ where: { id: r.gameId }, data: { listingCount: { decrement: 1 } } }).catch(() => undefined);
    void notify({ userId: r.sellerId, type: 'SYSTEM', title: 'İlanının süresi doldu', body: `"${r.title}" — tek dokunuşla yeniden yayınlayabilirsin.`, data: { listingId: r.id }, push: false });
  }
  return rows.length;
}

export async function cleanupSessions() {
  const r = await prisma.session.deleteMany({ where: { OR: [{ expiresAt: { lt: new Date() } }, { revokedAt: { lt: new Date(Date.now() - 7 * 86_400_000) } }] } });
  await prisma.verificationCode.deleteMany({ where: { expiresAt: { lt: new Date(Date.now() - 86_400_000) } } });
  return r.count;
}

export function startScheduler() {
  const timers = [
    setInterval(() => void withLock('offers', 55, expireOffers), 60_000),
    setInterval(() => void withLock('listings', 3500, expireListings), 3_600_000),
    setInterval(() => void withLock('sessions', 3500, cleanupSessions), 6 * 3_600_000),
  ];
  timers.forEach((t) => t.unref());
  return () => timers.forEach(clearInterval);
}

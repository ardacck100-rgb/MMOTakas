import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../lib/prisma.js';
import { optionalAuth } from '../../middleware/auth.js';
import { listingCardInclude, miniUserSelect } from '../../lib/selects.js';
import { validate } from '../../lib/validate.js';

export const homeRouter = Router();

/** Basit TTL önbelleği — ana sayfa yoğun okunur, saniyelik tazelik yeterli. */
let cache: { at: number; data: unknown } | null = null;
const TTL_MS = 30_000;

async function buildHome() {
  const weekAgo = new Date(Date.now() - 7 * 86_400_000);
  const [latest, featured, popularGames, recentTrades, trendingRaw, featuredSellers] = await Promise.all([
    prisma.listing.findMany({ where: { status: 'ACTIVE' }, orderBy: { createdAt: 'desc' }, take: 12, include: listingCardInclude }),
    prisma.listing.findMany({ where: { status: 'ACTIVE', isFeatured: true }, orderBy: { bumpedAt: 'desc' }, take: 8, include: listingCardInclude }),
    prisma.game.findMany({
      where: { isActive: true },
      orderBy: [{ listingCount: 'desc' }, { followerCount: 'desc' }],
      take: 10,
      select: { id: true, slug: true, name: true, shortName: true, iconUrl: true, coverUrl: true, color: true, listingCount: true, followerCount: true },
    }),
    prisma.trade.findMany({
      where: { status: 'COMPLETED' },
      orderBy: { completedAt: 'desc' },
      take: 10,
      select: {
        id: true,
        completedAt: true,
        partyA: { select: { id: true, username: true, displayName: true, avatarUrl: true } },
        partyB: { select: { id: true, username: true, displayName: true, avatarUrl: true } },
        listing: { select: { id: true, title: true, price: true, currency: true, game: { select: { name: true, iconUrl: true, color: true } } } },
      },
    }),
    // Trend itemler: son 7 günde en çok ilan + görüntülenme alan katalog itemleri
    prisma.$queryRaw<{ itemId: string; listings: bigint; views: bigint; minPrice: number | null }[]>`
      SELECT "itemId", COUNT(*)::bigint AS listings, COALESCE(SUM("viewCount"),0)::bigint AS views, MIN(price)::float AS "minPrice"
      FROM "Listing"
      WHERE "itemId" IS NOT NULL AND "createdAt" > ${weekAgo} AND status IN ('ACTIVE','SOLD','RESERVED')
      GROUP BY "itemId"
      ORDER BY (COUNT(*) * 10 + COALESCE(SUM("viewCount"),0)) DESC
      LIMIT 10`,
    prisma.user.findMany({
      where: { status: 'ACTIVE', completedTrades: { gt: 0 } },
      orderBy: [{ trustScore: 'desc' }, { ratingAvg: 'desc' }, { completedTrades: 'desc' }],
      take: 10,
      select: { ...miniUserSelect, completedTrades: true },
    }),
  ]);

  const items = trendingRaw.length
    ? await prisma.item.findMany({
        where: { id: { in: trendingRaw.map((t) => t.itemId) } },
        select: { id: true, name: true, iconUrl: true, rarity: true, game: { select: { id: true, name: true, slug: true, color: true } } },
      })
    : [];
  const trendingItems = trendingRaw
    .map((t) => {
      const item = items.find((i) => i.id === t.itemId);
      return item ? { ...item, listings: Number(t.listings), views: Number(t.views), minPrice: t.minPrice } : null;
    })
    .filter(Boolean);

  return { latest, featured, popularGames, recentTrades, trendingItems, featuredSellers };
}

homeRouter.get('/', optionalAuth, async (_req, res) => {
  if (!cache || Date.now() - cache.at > TTL_MS) cache = { at: Date.now(), data: await buildHome() };
  res.set('Cache-Control', 'public, max-age=15');
  res.json(cache.data);
});

/** Arama önerileri: oyun, item ve kullanıcı eşleşmeleri */
homeRouter.get('/suggest', validate({ query: z.object({ q: z.string().trim().min(2).max(60) }) }), async (req, res) => {
  const q = req.valid!.query.q as string;
  const [games, items, users] = await Promise.all([
    prisma.game.findMany({ where: { isActive: true, OR: [{ name: { contains: q, mode: 'insensitive' } }, { shortName: { contains: q, mode: 'insensitive' } }] }, take: 5, select: { id: true, slug: true, name: true, iconUrl: true, color: true } }),
    prisma.item.findMany({ where: { isActive: true, name: { contains: q, mode: 'insensitive' } }, take: 8, select: { id: true, name: true, iconUrl: true, rarity: true, game: { select: { id: true, name: true } } } }),
    prisma.user.findMany({ where: { status: 'ACTIVE', OR: [{ usernameLower: { contains: q.toLowerCase() } }, { displayName: { contains: q, mode: 'insensitive' } }] }, take: 5, select: miniUserSelect }),
  ]);
  res.json({ games, items, users });
});

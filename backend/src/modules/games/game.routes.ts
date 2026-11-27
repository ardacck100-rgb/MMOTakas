import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../lib/prisma.js';
import { validate, zId } from '../../lib/validate.js';
import { optionalAuth, requireAuth, me } from '../../middleware/auth.js';
import { notFound } from '../../lib/errors.js';

export const gameRouter = Router();

const gameSelect = {
  id: true,
  slug: true,
  name: true,
  shortName: true,
  description: true,
  iconUrl: true,
  coverUrl: true,
  color: true,
  currencyName: true,
  followerCount: true,
  listingCount: true,
} as const;

/** Tüm aktif oyunlar — mobil uygulama bunu önbelleğe alır (offline katalog). */
gameRouter.get('/', optionalAuth, async (req, res) => {
  const games = await prisma.game.findMany({
    where: { isActive: true },
    orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
    select: gameSelect,
  });
  let followed = new Set<string>();
  if (req.user) {
    const f = await prisma.gameFollow.findMany({ where: { userId: req.user.id }, select: { gameId: true } });
    followed = new Set(f.map((x) => x.gameId));
  }
  res.set('Cache-Control', 'public, max-age=60');
  res.json({ items: games.map((g) => ({ ...g, isFollowing: followed.has(g.id) })) });
});

/** Oyun detayı: sunucular, kategoriler (oyuna özel + genel) ve dinamik alan tanımları */
gameRouter.get('/:slug', optionalAuth, validate({ params: z.object({ slug: z.string().max(80) }) }), async (req, res) => {
  const slug = req.valid!.params.slug;
  const game = await prisma.game.findFirst({
    where: { isActive: true, OR: [{ slug }, { id: slug }] },
    select: {
      ...gameSelect,
      servers: { where: { isActive: true }, orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }], select: { id: true, name: true, slug: true, region: true } },
    },
  });
  if (!game) throw notFound('Oyun');
  const categories = await prisma.category.findMany({
    where: { isActive: true, OR: [{ gameId: game.id }, { gameId: null }] },
    orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
    select: { id: true, name: true, slug: true, kind: true, icon: true, fields: true, hasUpgrade: true, gameId: true },
  });
  const isFollowing = req.user
    ? !!(await prisma.gameFollow.findUnique({ where: { userId_gameId: { userId: req.user.id, gameId: game.id } } }))
    : false;
  res.json({ ...game, categories, isFollowing });
});

/** Item kataloğunda arama (ilan oluştururken otomatik tamamlama) */
gameRouter.get(
  '/:id/items',
  validate({ params: z.object({ id: zId }), query: z.object({ q: z.string().max(60).optional(), categoryId: zId.optional() }) }),
  async (req, res) => {
    const { q, categoryId } = req.valid!.query;
    const items = await prisma.item.findMany({
      where: {
        gameId: req.valid!.params.id,
        isActive: true,
        ...(categoryId ? { categoryId } : {}),
        ...(q ? { name: { contains: q, mode: 'insensitive' } } : {}),
      },
      orderBy: { name: 'asc' },
      take: 30,
      select: { id: true, name: true, iconUrl: true, rarity: true, categoryId: true, maxUpgrade: true },
    });
    res.json({ items });
  },
);

gameRouter.post('/:id/follow', requireAuth, validate({ params: z.object({ id: zId }) }), async (req, res) => {
  const gameId = req.valid!.params.id;
  const userId = me(req).id;
  const exists = await prisma.gameFollow.findUnique({ where: { userId_gameId: { userId, gameId } } });
  if (!exists) {
    await prisma.$transaction([
      prisma.gameFollow.create({ data: { userId, gameId } }),
      prisma.game.update({ where: { id: gameId }, data: { followerCount: { increment: 1 } } }),
    ]);
  }
  res.json({ following: true });
});

gameRouter.delete('/:id/follow', requireAuth, validate({ params: z.object({ id: zId }) }), async (req, res) => {
  const gameId = req.valid!.params.id;
  const userId = me(req).id;
  const r = await prisma.gameFollow.deleteMany({ where: { userId, gameId } });
  if (r.count) await prisma.game.update({ where: { id: gameId }, data: { followerCount: { decrement: 1 } } });
  res.json({ following: false });
});

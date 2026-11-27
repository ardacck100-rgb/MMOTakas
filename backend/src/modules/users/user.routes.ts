import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../lib/prisma.js';
import { validate, zId, zLongText, zText, paginate } from '../../lib/validate.js';
import { optionalAuth, requireAuth, me } from '../../middleware/auth.js';
import { miniUserSelect, publicUserSelect, toPublicUser, listingCardInclude } from '../../lib/selects.js';
import { badRequest, notFound } from '../../lib/errors.js';
import { isOwnUpload } from '../../lib/storage.js';
import { isOnline } from '../../realtime/bus.js';
import { toPrivateUser } from '../auth/auth.routes.js';
import { notify } from '../notifications/notification.service.js';
import { xpForLevel } from '../trust/trust.service.js';

export const userRouter = Router();

userRouter.patch(
  '/me',
  requireAuth,
  validate({
    body: z.object({
      displayName: zText(2, 40).optional(),
      bio: zLongText(0, 500).optional(),
      avatarUrl: z.string().url().max(500).refine(isOwnUpload, 'Avatar platforma yüklenmeli').nullish(),
      locale: z.enum(['tr', 'en']).optional(),
    }),
  }),
  async (req, res) => {
    const user = await prisma.user.update({ where: { id: me(req).id }, data: req.valid!.body });
    res.json({ user: toPrivateUser(user) });
  },
);

/** Kendi favorilerim / takip ettiklerim */
userRouter.get('/me/favorites', requireAuth, validate({ query: z.object({ cursor: z.string().optional(), limit: z.coerce.number().int().min(1).max(50).default(20) }) }), async (req, res) => {
  const { cursor, limit } = req.valid!.query;
  const userId = me(req).id;
  const rows = await prisma.favorite.findMany({
    where: { userId },
    orderBy: { createdAt: 'desc' },
    take: limit + 1,
    ...(cursor ? { cursor: { userId_listingId: { userId, listingId: cursor } }, skip: 1 } : {}),
    include: { listing: { include: listingCardInclude } },
  });
  const hasMore = rows.length > limit;
  const page = hasMore ? rows.slice(0, limit) : rows;
  res.json({ items: page.map((f) => ({ ...f.listing, isFavorited: true })), nextCursor: hasMore ? page[page.length - 1]!.listingId : null });
});

userRouter.get('/me/following', requireAuth, async (req, res) => {
  const [users, games] = await Promise.all([
    prisma.userFollow.findMany({ where: { followerId: me(req).id }, orderBy: { createdAt: 'desc' }, include: { following: { select: miniUserSelect } }, take: 200 }),
    prisma.gameFollow.findMany({ where: { userId: me(req).id }, include: { game: { select: { id: true, slug: true, name: true, iconUrl: true, color: true, listingCount: true } } } }),
  ]);
  res.json({ users: users.map((u) => ({ ...u.following, isOnline: isOnline(u.followingId) })), games: games.map((g) => g.game) });
});

userRouter.get('/me/stats', requireAuth, async (req, res) => {
  const id = me(req).id;
  const [user, activeListings, pendingIncoming, activeTrades] = await Promise.all([
    prisma.user.findUniqueOrThrow({ where: { id }, select: { xp: true, level: true, trustScore: true } }),
    prisma.listing.count({ where: { sellerId: id, status: 'ACTIVE' } }),
    prisma.tradeOffer.count({ where: { toUserId: id, status: 'PENDING' } }),
    prisma.trade.count({ where: { OR: [{ partyAId: id }, { partyBId: id }], status: 'IN_PROGRESS' } }),
  ]);
  res.json({
    ...user,
    nextLevelXp: xpForLevel(user.level + 1),
    currentLevelXp: xpForLevel(user.level),
    activeListings,
    pendingIncoming,
    activeTrades,
  });
});

/** Herkese açık profil (kullanıcı adı veya id ile) */
userRouter.get('/:handle', optionalAuth, validate({ params: z.object({ handle: z.string().max(40) }) }), async (req, res) => {
  const h = req.valid!.params.handle;
  const user = await prisma.user.findFirst({
    where: { OR: [{ id: h }, { usernameLower: h.toLowerCase() }], status: { not: 'BANNED' } },
    select: { ...publicUserSelect, bio: true, badges: { ...publicUserSelect.badges, take: 50 } },
  });
  if (!user) throw notFound('Kullanıcı');
  const [activeListings, followers, following, isFollowing, ratingDist] = await Promise.all([
    prisma.listing.count({ where: { sellerId: user.id, status: 'ACTIVE' } }),
    prisma.userFollow.count({ where: { followingId: user.id } }),
    prisma.userFollow.count({ where: { followerId: user.id } }),
    req.user ? prisma.userFollow.findUnique({ where: { followerId_followingId: { followerId: req.user.id, followingId: user.id } } }).then(Boolean) : false,
    prisma.review.groupBy({ by: ['rating'], where: { targetId: user.id }, _count: true }),
  ]);
  res.json({
    ...toPublicUser(user),
    bio: user.bio,
    isOnline: isOnline(user.id),
    stats: {
      activeListings,
      followers,
      following,
      ratingDistribution: Object.fromEntries([1, 2, 3, 4, 5].map((r) => [r, ratingDist.find((d) => d.rating === r)?._count ?? 0])),
    },
    isFollowing,
  });
});

userRouter.get(
  '/:id/reviews',
  validate({ params: z.object({ id: zId }), query: z.object({ cursor: zId.optional(), limit: z.coerce.number().int().min(1).max(50).default(20) }) }),
  async (req, res) => {
    const { cursor, limit } = req.valid!.query;
    const rows = await prisma.review.findMany({
      where: { targetId: req.valid!.params.id },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: limit + 1,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
      include: { author: { select: miniUserSelect }, trade: { select: { listing: { select: { id: true, title: true } } } } },
    });
    res.json(paginate(rows, limit));
  },
);

userRouter.post('/:id/follow', requireAuth, validate({ params: z.object({ id: zId }) }), async (req, res) => {
  const followingId = req.valid!.params.id;
  const followerId = me(req).id;
  if (followerId === followingId) throw badRequest('Kendinizi takip edemezsiniz');
  const target = await prisma.user.findUnique({ where: { id: followingId }, select: { id: true } });
  if (!target) throw notFound('Kullanıcı');
  const existing = await prisma.userFollow.findUnique({ where: { followerId_followingId: { followerId, followingId } } });
  if (!existing) {
    await prisma.userFollow.create({ data: { followerId, followingId } });
    void notify({ userId: followingId, type: 'SYSTEM', title: 'Yeni takipçi', body: `@${me(req).username} seni takip etmeye başladı`, data: { userId: followerId }, push: false });
  }
  res.json({ following: true });
});

userRouter.delete('/:id/follow', requireAuth, validate({ params: z.object({ id: zId }) }), async (req, res) => {
  await prisma.userFollow.deleteMany({ where: { followerId: me(req).id, followingId: req.valid!.params.id } });
  res.json({ following: false });
});

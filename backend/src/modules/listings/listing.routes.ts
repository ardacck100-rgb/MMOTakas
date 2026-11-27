import { Router } from 'express';
import { z } from 'zod';
import * as svc from './listing.service.js';
import { validate, zId, zLongText, zText } from '../../lib/validate.js';
import { optionalAuth, requireAuth, me } from '../../middleware/auth.js';
import { listingCreateLimiter, writeLimiter } from '../../middleware/rateLimit.js';
import { prisma } from '../../lib/prisma.js';
import { getOrCreateListingRoom } from '../chat/chat.service.js';

export const listingRouter = Router();

const zBoolQ = z.enum(['true', 'false']).transform((v) => v === 'true');

const mediaSchema = z.object({
  url: z.string().url().max(500),
  thumbUrl: z.string().url().max(500).optional(),
  type: z.enum(['IMAGE', 'VIDEO']).default('IMAGE'),
  width: z.number().int().positive().max(10000).optional(),
  height: z.number().int().positive().max(10000).optional(),
});

const baseListing = {
  serverId: zId.nullish(),
  categoryId: zId.nullish(),
  itemId: zId.nullish(),
  type: z.enum(['SELL', 'BUY', 'TRADE']),
  title: zText(3, 90),
  description: zLongText(0, 3000).optional(),
  upgradeLevel: z.number().int().min(0).max(30).nullish(),
  quantity: z.number().int().min(1).max(1_000_000_000),
  price: z.number().nonnegative().max(999_999_999).multipleOf(0.01).nullish(),
  currency: z.enum(['TRY', 'USD', 'EUR']).default('TRY'),
  acceptsTrade: z.boolean().default(false),
  tradeWants: zText(0, 200).nullish(),
  attributes: z.record(z.union([z.string().max(120), z.number(), z.boolean()])).optional(),
  media: z.array(mediaSchema).max(10).optional(),
};

const createSchema = z.object({ gameId: zId, ...baseListing });
const updateSchema = z.object(baseListing).partial();

export const searchSchema = z.object({
  q: z.string().trim().max(80).optional(),
  gameId: zId.optional(),
  gameSlug: z.string().max(80).optional(),
  serverId: zId.optional(),
  categoryId: zId.optional(),
  categorySlug: z.string().max(80).optional(),
  itemId: zId.optional(),
  sellerId: zId.optional(),
  type: z.enum(['SELL', 'BUY', 'TRADE']).optional(),
  acceptsTrade: zBoolQ.optional(),
  following: zBoolQ.optional(),
  minPrice: z.coerce.number().nonnegative().optional(),
  maxPrice: z.coerce.number().nonnegative().optional(),
  minUpgrade: z.coerce.number().int().min(0).optional(),
  maxUpgrade: z.coerce.number().int().min(0).optional(),
  sort: z.enum(['newest', 'price_asc', 'price_desc', 'popular']).default('newest'),
  cursor: zId.optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

const idParam = z.object({ id: zId });

listingRouter.get('/', optionalAuth, validate({ query: searchSchema }), async (req, res) => {
  res.json(await svc.searchListings(req.valid!.query, req.user?.id));
});

/** Giriş yapmış kullanıcının kendi ilanları (tüm durumlar) */
listingRouter.get(
  '/mine',
  requireAuth,
  validate({ query: z.object({ status: z.enum(['PENDING_REVIEW', 'ACTIVE', 'RESERVED', 'SOLD', 'EXPIRED', 'REMOVED']).optional(), cursor: zId.optional(), limit: z.coerce.number().int().min(1).max(50).default(20) }) }),
  async (req, res) => {
    const { status, cursor, limit } = req.valid!.query;
    res.json(
      await svc.searchListings({ sellerId: me(req).id, status: status ?? 'ACTIVE', sort: 'newest', cursor, limit }, me(req).id),
    );
  },
);

listingRouter.post('/', requireAuth, listingCreateLimiter, validate({ body: createSchema }), async (req, res) => {
  res.status(201).json(await svc.createListing(me(req).id, req.valid!.body));
});

listingRouter.get('/:id', optionalAuth, validate({ params: idParam }), async (req, res) => {
  const isStaff = req.user?.role === 'ADMIN' || req.user?.role === 'MODERATOR';
  res.json(await svc.getListing(req.valid!.params.id, { id: req.user?.id, ip: req.ip, isStaff }));
});

listingRouter.get('/:id/similar', validate({ params: idParam }), async (req, res) => {
  res.json({ items: await svc.similarListings(req.valid!.params.id) });
});

listingRouter.get('/:id/price-history', validate({ params: idParam }), async (req, res) => {
  const items = await prisma.priceHistory.findMany({
    where: { listingId: req.valid!.params.id },
    orderBy: { createdAt: 'asc' },
    take: 100,
    select: { price: true, createdAt: true },
  });
  res.json({ items });
});

/** İlanın herkese açık sohbet odası */
listingRouter.get('/:id/chat', validate({ params: idParam }), async (req, res) => {
  res.json(await getOrCreateListingRoom(req.valid!.params.id));
});

listingRouter.patch('/:id', requireAuth, writeLimiter, validate({ params: idParam, body: updateSchema }), async (req, res) => {
  res.json(await svc.updateListing(me(req).id, req.valid!.params.id, req.valid!.body));
});

listingRouter.post(
  '/:id/status',
  requireAuth,
  writeLimiter,
  validate({ params: idParam, body: z.object({ status: z.enum(['ACTIVE', 'RESERVED', 'SOLD', 'REMOVED']) }) }),
  async (req, res) => {
    res.json(await svc.setListingStatus(me(req).id, req.valid!.params.id, req.valid!.body.status));
  },
);

listingRouter.delete('/:id', requireAuth, validate({ params: idParam }), async (req, res) => {
  await svc.setListingStatus(me(req).id, req.valid!.params.id, 'REMOVED');
  res.json({ ok: true });
});

listingRouter.post('/:id/bump', requireAuth, validate({ params: idParam }), async (req, res) => {
  res.json(await svc.bumpListing(me(req).id, req.valid!.params.id));
});

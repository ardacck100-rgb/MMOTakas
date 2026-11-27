import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../lib/prisma.js';
import { validate, zId } from '../../lib/validate.js';
import { requireAuth, me } from '../../middleware/auth.js';
import { notFound } from '../../lib/errors.js';

export const favoriteRouter = Router();
favoriteRouter.use(requireAuth);

favoriteRouter.post('/:listingId', validate({ params: z.object({ listingId: zId }) }), async (req, res) => {
  const listingId = req.valid!.params.listingId;
  const userId = me(req).id;
  const listing = await prisma.listing.findUnique({ where: { id: listingId }, select: { id: true } });
  if (!listing) throw notFound('İlan');
  const exists = await prisma.favorite.findUnique({ where: { userId_listingId: { userId, listingId } } });
  if (!exists) {
    await prisma.$transaction([
      prisma.favorite.create({ data: { userId, listingId } }),
      prisma.listing.update({ where: { id: listingId }, data: { favoriteCount: { increment: 1 } } }),
    ]);
  }
  res.json({ favorited: true });
});

favoriteRouter.delete('/:listingId', validate({ params: z.object({ listingId: zId }) }), async (req, res) => {
  const listingId = req.valid!.params.listingId;
  const r = await prisma.favorite.deleteMany({ where: { userId: me(req).id, listingId } });
  if (r.count) await prisma.listing.update({ where: { id: listingId }, data: { favoriteCount: { decrement: 1 } } });
  res.json({ favorited: false });
});

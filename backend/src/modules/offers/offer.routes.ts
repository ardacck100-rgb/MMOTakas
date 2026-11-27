import { Router } from 'express';
import { z } from 'zod';
import * as svc from './offer.service.js';
import { validate, zId, zLongText, zText } from '../../lib/validate.js';
import { requireAuth, me } from '../../middleware/auth.js';
import { writeLimiter } from '../../middleware/rateLimit.js';

export const offerRouter = Router();
offerRouter.use(requireAuth);

const line = z.object({
  listingId: zId.nullish(),
  description: zText(1, 160),
  quantity: z.number().int().min(1).max(1_000_000_000).default(1),
  amount: z.number().nonnegative().max(999_999_999).nullish(),
});

const body = z.object({
  give: z.array(line).max(10).default([]),
  want: z.array(line).max(10).default([]),
  message: zLongText(0, 1000).optional(),
  expiresInHours: z.number().int().min(1).max(168).optional(),
});

const idParam = z.object({ id: zId });

offerRouter.post(
  '/',
  writeLimiter,
  validate({ body: body.extend({ listingId: zId.nullish(), toUserId: zId.nullish() }) }),
  async (req, res) => {
    res.status(201).json(await svc.createOffer(me(req).id, req.valid!.body));
  },
);

offerRouter.get(
  '/',
  validate({
    query: z.object({
      box: z.enum(['incoming', 'outgoing', 'all']).default('all'),
      status: z.enum(['PENDING', 'ACCEPTED', 'REJECTED', 'CANCELLED', 'EXPIRED', 'COUNTERED']).optional(),
      cursor: zId.optional(),
      limit: z.coerce.number().int().min(1).max(50).default(20),
    }),
  }),
  async (req, res) => {
    const { box, status, cursor, limit } = req.valid!.query;
    res.json(await svc.listOffers(me(req).id, box, status, cursor, limit));
  },
);

offerRouter.get('/:id', validate({ params: idParam }), async (req, res) => {
  res.json(await svc.getOffer(me(req).id, req.valid!.params.id));
});

offerRouter.post('/:id/accept', writeLimiter, validate({ params: idParam }), async (req, res) => {
  res.json(await svc.acceptOffer(me(req).id, req.valid!.params.id));
});

offerRouter.post('/:id/reject', writeLimiter, validate({ params: idParam }), async (req, res) => {
  res.json(await svc.rejectOffer(me(req).id, req.valid!.params.id));
});

offerRouter.post('/:id/cancel', writeLimiter, validate({ params: idParam }), async (req, res) => {
  res.json(await svc.cancelOffer(me(req).id, req.valid!.params.id));
});

offerRouter.post('/:id/counter', writeLimiter, validate({ params: idParam, body }), async (req, res) => {
  res.status(201).json(await svc.counterOffer(me(req).id, req.valid!.params.id, req.valid!.body));
});

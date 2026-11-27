import { Router } from 'express';
import { z } from 'zod';
import * as svc from './trade.service.js';
import { validate, zId, zLongText, zText } from '../../lib/validate.js';
import { requireAuth, me } from '../../middleware/auth.js';
import { writeLimiter } from '../../middleware/rateLimit.js';
import { isOwnUpload } from '../../lib/storage.js';

export const tradeRouter = Router();
tradeRouter.use(requireAuth);

const idParam = z.object({ id: zId });

tradeRouter.get(
  '/',
  validate({
    query: z.object({
      status: z.enum(['IN_PROGRESS', 'COMPLETED', 'CANCELLED', 'DISPUTED']).optional(),
      cursor: zId.optional(),
      limit: z.coerce.number().int().min(1).max(50).default(20),
    }),
  }),
  async (req, res) => {
    const { status, cursor, limit } = req.valid!.query;
    res.json(await svc.listTrades(me(req).id, status, cursor, limit));
  },
);

tradeRouter.get('/:id', validate({ params: idParam }), async (req, res) => {
  res.json(await svc.getTrade(me(req).id, req.valid!.params.id));
});

tradeRouter.post('/:id/confirm', writeLimiter, validate({ params: idParam }), async (req, res) => {
  res.json(await svc.confirmTrade(me(req).id, req.valid!.params.id));
});

tradeRouter.post('/:id/cancel', writeLimiter, validate({ params: idParam, body: z.object({ reason: zText(3, 300) }) }), async (req, res) => {
  res.json(await svc.cancelTrade(me(req).id, req.valid!.params.id, req.valid!.body.reason));
});

tradeRouter.post(
  '/:id/dispute',
  writeLimiter,
  validate({
    params: idParam,
    body: z.object({ reason: zLongText(10, 2000), evidence: z.array(z.string().url().refine(isOwnUpload, 'Kanıt platforma yüklenmeli')).max(10).default([]) }),
  }),
  async (req, res) => {
    res.json(await svc.disputeTrade(me(req).id, req.valid!.params.id, req.valid!.body.reason, req.valid!.body.evidence));
  },
);

tradeRouter.post(
  '/:id/review',
  writeLimiter,
  validate({
    params: idParam,
    body: z.object({
      rating: z.number().int().min(1).max(5),
      comment: zLongText(0, 1000).optional(),
      reportScam: z.boolean().default(false),
      scamReason: zLongText(0, 1000).optional(),
    }),
  }),
  async (req, res) => {
    res.status(201).json(await svc.reviewTrade(me(req).id, req.valid!.params.id, req.valid!.body));
  },
);

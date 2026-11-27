import { Router } from 'express';
import { z } from 'zod';
import * as chat from './chat.service.js';
import { validate, zId, zLongText } from '../../lib/validate.js';
import { optionalAuth, requireAuth, me } from '../../middleware/auth.js';
import { messageLimiter } from '../../middleware/rateLimit.js';
import { prisma } from '../../lib/prisma.js';

export const chatRouter = Router();

chatRouter.get(
  '/',
  requireAuth,
  validate({ query: z.object({ cursor: zId.optional(), limit: z.coerce.number().int().min(1).max(50).default(30) }) }),
  async (req, res) => {
    const { cursor, limit } = req.valid!.query;
    res.json(await chat.listConversations(me(req).id, cursor, limit));
  },
);

chatRouter.get('/unread-count', requireAuth, async (req, res) => {
  const userId = me(req).id;
  const parts = await prisma.conversationParticipant.findMany({ where: { userId, muted: false }, select: { conversationId: true, lastReadAt: true } });
  let total = 0;
  for (const p of parts) {
    total += await prisma.message.count({
      where: { conversationId: p.conversationId, NOT: { senderId: userId }, ...(p.lastReadAt ? { createdAt: { gt: p.lastReadAt } } : {}) },
    });
  }
  res.json({ unread: total });
});

chatRouter.post(
  '/direct',
  requireAuth,
  validate({ body: z.object({ userId: zId, listingId: zId.nullish() }) }),
  async (req, res) => {
    const { userId, listingId } = req.valid!.body;
    res.status(201).json(await chat.getOrCreateDirect(me(req).id, userId, listingId));
  },
);

chatRouter.get(
  '/:id/messages',
  optionalAuth,
  validate({ params: z.object({ id: zId }), query: z.object({ before: zId.optional(), limit: z.coerce.number().int().min(1).max(100).default(40) }) }),
  async (req, res) => {
    const { before, limit } = req.valid!.query;
    res.json(await chat.getMessages(req.valid!.params.id, req.user?.id, before, limit));
  },
);

chatRouter.post(
  '/:id/messages',
  requireAuth,
  messageLimiter,
  validate({
    params: z.object({ id: zId }),
    body: z.object({
      type: z.enum(['TEXT', 'IMAGE', 'FILE']).default('TEXT'),
      body: zLongText(0, 2000).optional(),
      attachmentUrl: z.string().url().max(500).optional(),
      attachmentName: z.string().max(120).optional(),
      attachmentSize: z.number().int().nonnegative().optional(),
      attachmentMime: z.string().max(80).optional(),
    }),
  }),
  async (req, res) => {
    res.status(201).json(await chat.sendMessage(req.valid!.params.id, me(req).id, req.valid!.body));
  },
);

chatRouter.post('/:id/read', requireAuth, validate({ params: z.object({ id: zId }) }), async (req, res) => {
  res.json(await chat.markRead(req.valid!.params.id, me(req).id));
});

chatRouter.post(
  '/:id/mute',
  requireAuth,
  validate({ params: z.object({ id: zId }), body: z.object({ muted: z.boolean() }) }),
  async (req, res) => {
    await prisma.conversationParticipant.updateMany({
      where: { conversationId: req.valid!.params.id, userId: me(req).id },
      data: { muted: req.valid!.body.muted },
    });
    res.json({ ok: true });
  },
);

chatRouter.delete('/messages/:messageId', requireAuth, validate({ params: z.object({ messageId: zId }) }), async (req, res) => {
  await chat.deleteMessage(req.valid!.params.messageId, me(req).id);
  res.json({ ok: true });
});

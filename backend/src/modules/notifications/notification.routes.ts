import { Router } from 'express';
import { z } from 'zod';
import { requireAuth, me } from '../../middleware/auth.js';
import { prisma } from '../../lib/prisma.js';
import { paginate, validate, zId, zPage } from '../../lib/validate.js';

export const notificationRouter = Router();
notificationRouter.use(requireAuth);

notificationRouter.get('/', validate({ query: zPage.extend({ unread: z.coerce.boolean().optional() }) }), async (req, res) => {
  const { cursor, limit, unread } = req.valid!.query;
  const userId = me(req).id;
  const rows = await prisma.notification.findMany({
    where: { userId, ...(unread ? { readAt: null } : {}) },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    take: limit + 1,
    ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
  });
  const unreadCount = await prisma.notification.count({ where: { userId, readAt: null } });
  res.json({ ...paginate(rows, limit), unreadCount });
});

notificationRouter.post('/read', validate({ body: z.object({ ids: z.array(zId).max(100).optional() }) }), async (req, res) => {
  const { ids } = req.valid!.body;
  await prisma.notification.updateMany({
    where: { userId: me(req).id, readAt: null, ...(ids?.length ? { id: { in: ids } } : {}) },
    data: { readAt: new Date() },
  });
  res.json({ ok: true });
});

notificationRouter.post(
  '/devices',
  validate({ body: z.object({ token: z.string().min(10).max(255), platform: z.enum(['android', 'ios', 'web']).default('android') }) }),
  async (req, res) => {
    const { token, platform } = req.valid!.body;
    await prisma.deviceToken.upsert({
      where: { token },
      create: { token, platform, userId: me(req).id },
      update: { userId: me(req).id, platform },
    });
    res.status(201).json({ ok: true });
  },
);

notificationRouter.delete('/devices', validate({ body: z.object({ token: z.string().min(10).max(255) }) }), async (req, res) => {
  await prisma.deviceToken.deleteMany({ where: { token: req.valid!.body.token, userId: me(req).id } });
  res.json({ ok: true });
});

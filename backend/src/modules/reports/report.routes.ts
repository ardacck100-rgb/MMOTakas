import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../lib/prisma.js';
import { validate, zId, zLongText } from '../../lib/validate.js';
import { requireAuth, me } from '../../middleware/auth.js';
import { writeLimiter } from '../../middleware/rateLimit.js';
import { badRequest, conflict } from '../../lib/errors.js';
import { isOwnUpload } from '../../lib/storage.js';

export const reportRouter = Router();
reportRouter.use(requireAuth);

reportRouter.post(
  '/',
  writeLimiter,
  validate({
    body: z
      .object({
        type: z.enum(['SCAM', 'SPAM', 'FAKE_LISTING', 'ABUSE', 'OTHER']),
        reason: zLongText(10, 2000),
        targetUserId: zId.optional(),
        listingId: zId.optional(),
        tradeId: zId.optional(),
        messageId: zId.optional(),
        evidence: z.array(z.string().url().refine(isOwnUpload, 'Kanıt platforma yüklenmeli')).max(10).default([]),
      })
      .refine((b) => b.targetUserId || b.listingId || b.tradeId || b.messageId, 'Raporlanacak bir hedef seçin'),
  }),
  async (req, res) => {
    const reporterId = me(req).id;
    const b = req.valid!.body;
    if (b.targetUserId === reporterId) throw badRequest('Kendinizi raporlayamazsınız');

    let targetUserId = b.targetUserId as string | undefined;
    if (!targetUserId && b.listingId) targetUserId = (await prisma.listing.findUnique({ where: { id: b.listingId }, select: { sellerId: true } }))?.sellerId;
    if (!targetUserId && b.messageId) targetUserId = (await prisma.message.findUnique({ where: { id: b.messageId }, select: { senderId: true } }))?.senderId ?? undefined;

    // Aynı hedef için 24 saatte bir rapor (rapor spam'ini engeller)
    const recent = await prisma.report.findFirst({
      where: { reporterId, targetUserId, listingId: b.listingId, createdAt: { gt: new Date(Date.now() - 86_400_000) } },
    });
    if (recent) throw conflict('Bu hedef için zaten bir raporunuz var, inceleniyor');

    const report = await prisma.report.create({ data: { ...b, targetUserId, reporterId } });
    res.status(201).json({ id: report.id, status: report.status });
  },
);

reportRouter.get('/mine', async (req, res) => {
  const items = await prisma.report.findMany({
    where: { reporterId: me(req).id },
    orderBy: { createdAt: 'desc' },
    take: 50,
    select: { id: true, type: true, status: true, reason: true, resolution: true, createdAt: true, resolvedAt: true },
  });
  res.json({ items });
});

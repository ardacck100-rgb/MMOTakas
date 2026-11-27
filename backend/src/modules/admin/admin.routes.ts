import { Router } from 'express';
import { z } from 'zod';
import type { Prisma } from '@prisma/client';
import { prisma } from '../../lib/prisma.js';
import { validate, zId, zLongText, zText, paginate } from '../../lib/validate.js';
import { requireAuth, requireRole, invalidateUserStatus, me } from '../../middleware/auth.js';
import { badRequest, forbidden, notFound } from '../../lib/errors.js';
import { listingCardInclude, miniUserSelect } from '../../lib/selects.js';
import { recomputeUser } from '../trust/trust.service.js';
import { notify } from '../notifications/notification.service.js';
import { onlineCount, emitToUser } from '../../realtime/bus.js';
import { audit } from './audit.js';
import { catalogRouter } from './catalog.routes.js';

export const adminRouter = Router();
adminRouter.use(requireAuth, requireRole('ADMIN', 'MODERATOR'));
adminRouter.use(catalogRouter);

const adminOnly = requireRole('ADMIN');
const pageQ = { cursor: zId.optional(), limit: z.coerce.number().int().min(1).max(100).default(25) };

// ─────────────────────────── İstatistikler ───────────────────────────

adminRouter.get('/stats', async (_req, res) => {
  const dayAgo = new Date(Date.now() - 86_400_000);
  const [users, newUsers24h, active24h, banned, listingsActive, listingsTotal, tradesCompleted, tradesActive, disputes, openReports, scamReports, offers24h, messages24h] =
    await Promise.all([
      prisma.user.count(),
      prisma.user.count({ where: { createdAt: { gt: dayAgo } } }),
      prisma.user.count({ where: { lastSeenAt: { gt: dayAgo } } }),
      prisma.user.count({ where: { status: 'BANNED' } }),
      prisma.listing.count({ where: { status: 'ACTIVE' } }),
      prisma.listing.count(),
      prisma.trade.count({ where: { status: 'COMPLETED' } }),
      prisma.trade.count({ where: { status: 'IN_PROGRESS' } }),
      prisma.trade.count({ where: { status: 'DISPUTED' } }),
      prisma.report.count({ where: { status: { in: ['OPEN', 'REVIEWING'] } } }),
      prisma.report.count({ where: { type: 'SCAM', status: { in: ['OPEN', 'REVIEWING'] } } }),
      prisma.tradeOffer.count({ where: { createdAt: { gt: dayAgo } } }),
      prisma.message.count({ where: { createdAt: { gt: dayAgo } } }),
    ]);

  const series = await prisma.$queryRaw<{ day: Date; users: bigint; listings: bigint; trades: bigint }[]>`
    WITH days AS (SELECT generate_series(date_trunc('day', now()) - interval '29 days', date_trunc('day', now()), interval '1 day') AS day)
    SELECT d.day,
      (SELECT COUNT(*) FROM "User" u WHERE date_trunc('day', u."createdAt") = d.day)::bigint AS users,
      (SELECT COUNT(*) FROM "Listing" l WHERE date_trunc('day', l."createdAt") = d.day)::bigint AS listings,
      (SELECT COUNT(*) FROM "Trade" t WHERE t."completedAt" IS NOT NULL AND date_trunc('day', t."completedAt") = d.day)::bigint AS trades
    FROM days d ORDER BY d.day`;

  const topGames = await prisma.game.findMany({ orderBy: { listingCount: 'desc' }, take: 8, select: { id: true, name: true, color: true, listingCount: true, followerCount: true } });

  res.json({
    totals: { users, newUsers24h, active24h, online: onlineCount(), banned, listingsActive, listingsTotal, tradesCompleted, tradesActive, disputes, openReports, scamReports, offers24h, messages24h },
    series: series.map((s) => ({ day: s.day.toISOString().slice(0, 10), users: Number(s.users), listings: Number(s.listings), trades: Number(s.trades) })),
    topGames,
  });
});

// ─────────────────────────── Kullanıcı yönetimi ───────────────────────────

adminRouter.get(
  '/users',
  validate({
    query: z.object({
      q: z.string().trim().max(80).optional(),
      status: z.enum(['ACTIVE', 'SUSPENDED', 'BANNED']).optional(),
      role: z.enum(['USER', 'MODERATOR', 'ADMIN']).optional(),
      ...pageQ,
    }),
  }),
  async (req, res) => {
    const { q, status, role, cursor, limit } = req.valid!.query;
    const where: Prisma.UserWhereInput = {
      ...(status ? { status } : {}),
      ...(role ? { role } : {}),
      ...(q ? { OR: [{ usernameLower: { contains: q.toLowerCase() } }, { email: { contains: q, mode: 'insensitive' } }, { displayName: { contains: q, mode: 'insensitive' } }, { id: q }] } : {}),
    };
    const rows = await prisma.user.findMany({
      where,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: limit + 1,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
      select: {
        id: true, username: true, displayName: true, email: true, phone: true, avatarUrl: true, role: true, status: true,
        isVerified: true, emailVerifiedAt: true, phoneVerifiedAt: true, trustScore: true, level: true, ratingAvg: true,
        ratingCount: true, completedTrades: true, scamReportCount: true, lastSeenAt: true, createdAt: true,
        _count: { select: { listings: true, reportsAgainst: true } },
      },
    });
    res.json(paginate(rows, limit));
  },
);

adminRouter.get('/users/:id', validate({ params: z.object({ id: zId }) }), async (req, res) => {
  const user = await prisma.user.findUnique({
    where: { id: req.valid!.params.id },
    include: {
      bans: { orderBy: { createdAt: 'desc' }, include: { issuedBy: { select: { username: true } } } },
      reportsAgainst: { orderBy: { createdAt: 'desc' }, take: 20, include: { reporter: { select: miniUserSelect } } },
      badges: { include: { badge: true } },
      sessions: { where: { revokedAt: null, expiresAt: { gt: new Date() } }, select: { id: true, ip: true, userAgent: true, createdAt: true } },
      _count: { select: { listings: true, reviewsReceived: true, offersSent: true, tradesA: true, tradesB: true } },
    },
  });
  if (!user) throw notFound('Kullanıcı');
  const { passwordHash: _p, ...safe } = user;
  res.json(safe);
});

adminRouter.patch(
  '/users/:id',
  validate({
    params: z.object({ id: zId }),
    body: z.object({
      isVerified: z.boolean().optional(),
      role: z.enum(['USER', 'MODERATOR', 'ADMIN']).optional(),
      status: z.enum(['ACTIVE', 'SUSPENDED']).optional(),
      displayName: zText(2, 40).optional(),
    }),
  }),
  async (req, res) => {
    const { id } = req.valid!.params;
    const body = req.valid!.body;
    if (body.role && req.user!.role !== 'ADMIN') throw forbidden('Rol değişikliği yalnızca admin yetkisindedir');
    if (id === me(req).id && body.role) throw badRequest('Kendi rolünüzü değiştiremezsiniz');
    const user = await prisma.user.update({ where: { id }, data: body, select: { id: true, username: true, role: true, status: true, isVerified: true } });
    invalidateUserStatus(id);
    await recomputeUser(id);
    if (body.isVerified) void notify({ userId: id, type: 'SYSTEM', title: 'Hesabın onaylandı ✔️', body: 'Artık "Onaylı Üye" rozetine sahipsin.' });
    await audit(req, 'user.update', 'User', id, body);
    res.json(user);
  },
);

adminRouter.post(
  '/users/:id/ban',
  validate({ params: z.object({ id: zId }), body: z.object({ reason: zText(3, 300), days: z.number().int().min(1).max(3650).nullish() }) }),
  async (req, res) => {
    const { id } = req.valid!.params;
    const { reason, days } = req.valid!.body;
    if (id === me(req).id) throw badRequest('Kendinizi yasaklayamazsınız');
    const target = await prisma.user.findUnique({ where: { id }, select: { role: true } });
    if (!target) throw notFound('Kullanıcı');
    if (target.role !== 'USER' && req.user!.role !== 'ADMIN') throw forbidden('Yetkili hesapları sadece admin yasaklayabilir');
    const expiresAt = days ? new Date(Date.now() + days * 86_400_000) : null;
    await prisma.$transaction([
      prisma.ban.create({ data: { userId: id, issuedById: me(req).id, reason, expiresAt } }),
      prisma.user.update({ where: { id }, data: { status: 'BANNED' } }),
      prisma.session.updateMany({ where: { userId: id, revokedAt: null }, data: { revokedAt: new Date() } }),
      // Yasaklanan kullanıcının aktif ilanları yayından kaldırılır
      prisma.listing.updateMany({ where: { sellerId: id, status: { in: ['ACTIVE', 'PENDING_REVIEW'] } }, data: { status: 'REMOVED', removedReason: 'Hesap yasaklandı' } }),
      prisma.tradeOffer.updateMany({ where: { OR: [{ fromUserId: id }, { toUserId: id }], status: 'PENDING' }, data: { status: 'CANCELLED' } }),
    ]);
    invalidateUserStatus(id);
    emitToUser(id, 'session:revoked', { reason });
    await audit(req, 'user.ban', 'User', id, { reason, days });
    res.json({ ok: true, expiresAt });
  },
);

adminRouter.post('/users/:id/unban', validate({ params: z.object({ id: zId }) }), async (req, res) => {
  const { id } = req.valid!.params;
  await prisma.$transaction([
    prisma.ban.updateMany({ where: { userId: id, liftedAt: null }, data: { liftedAt: new Date() } }),
    prisma.user.update({ where: { id }, data: { status: 'ACTIVE' } }),
  ]);
  invalidateUserStatus(id);
  await audit(req, 'user.unban', 'User', id);
  res.json({ ok: true });
});

adminRouter.post('/users/:id/badges', validate({ params: z.object({ id: zId }), body: z.object({ badgeId: zId }) }), async (req, res) => {
  const { id } = req.valid!.params;
  const badge = await prisma.badge.findUnique({ where: { id: req.valid!.body.badgeId } });
  if (!badge) throw notFound('Rozet');
  await prisma.userBadge.upsert({ where: { userId_badgeId: { userId: id, badgeId: badge.id } }, create: { userId: id, badgeId: badge.id }, update: {} });
  void notify({ userId: id, type: 'BADGE', title: 'Yeni rozet!', body: `"${badge.name}" rozeti sana verildi.`, data: { badge: badge.code } });
  await audit(req, 'user.badge.award', 'User', id, { badge: badge.code });
  res.json({ ok: true });
});

adminRouter.delete('/users/:id/badges/:badgeId', validate({ params: z.object({ id: zId, badgeId: zId }) }), async (req, res) => {
  const { id, badgeId } = req.valid!.params;
  await prisma.userBadge.deleteMany({ where: { userId: id, badgeId } });
  await audit(req, 'user.badge.revoke', 'User', id, { badgeId });
  res.json({ ok: true });
});

// ─────────────────────────── İlan yönetimi ───────────────────────────

adminRouter.get(
  '/listings',
  validate({
    query: z.object({
      q: z.string().trim().max(80).optional(),
      status: z.enum(['PENDING_REVIEW', 'ACTIVE', 'RESERVED', 'SOLD', 'EXPIRED', 'REMOVED']).optional(),
      gameId: zId.optional(),
      sellerId: zId.optional(),
      ...pageQ,
    }),
  }),
  async (req, res) => {
    const { q, status, gameId, sellerId, cursor, limit } = req.valid!.query;
    const rows = await prisma.listing.findMany({
      where: {
        ...(status ? { status } : {}),
        ...(gameId ? { gameId } : {}),
        ...(sellerId ? { sellerId } : {}),
        ...(q ? { OR: [{ title: { contains: q, mode: 'insensitive' } }, { id: q }] } : {}),
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: limit + 1,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
      include: { ...listingCardInclude, _count: { select: { reports: true } } },
    });
    res.json(paginate(rows, limit));
  },
);

adminRouter.patch(
  '/listings/:id',
  validate({
    params: z.object({ id: zId }),
    body: z.object({
      status: z.enum(['ACTIVE', 'REMOVED', 'PENDING_REVIEW']).optional(),
      isFeatured: z.boolean().optional(),
      removedReason: zText(3, 300).optional(),
    }),
  }),
  async (req, res) => {
    const { id } = req.valid!.params;
    const body = req.valid!.body;
    if (body.status === 'REMOVED' && !body.removedReason) throw badRequest('Kaldırma sebebi gerekli');
    const listing = await prisma.listing.update({
      where: { id },
      data: { ...body, ...(body.status === 'ACTIVE' ? { removedReason: null } : {}) },
      select: { id: true, title: true, status: true, isFeatured: true, sellerId: true },
    });
    if (body.status === 'REMOVED')
      void notify({ userId: listing.sellerId, type: 'SYSTEM', title: 'İlanın kaldırıldı', body: `"${listing.title}" — ${body.removedReason}`, data: { listingId: id } });
    if (body.status === 'ACTIVE')
      void notify({ userId: listing.sellerId, type: 'SYSTEM', title: 'İlanın yayında ✅', body: listing.title, data: { listingId: id } });
    await audit(req, 'listing.update', 'Listing', id, body);
    res.json(listing);
  },
);

// ─────────────────────────── Raporlar & dolandırıcılık ───────────────────────────

adminRouter.get(
  '/reports',
  validate({
    query: z.object({
      status: z.enum(['OPEN', 'REVIEWING', 'RESOLVED', 'REJECTED']).optional(),
      type: z.enum(['SCAM', 'SPAM', 'FAKE_LISTING', 'ABUSE', 'OTHER']).optional(),
      targetUserId: zId.optional(),
      ...pageQ,
    }),
  }),
  async (req, res) => {
    const { status, type, targetUserId, cursor, limit } = req.valid!.query;
    const rows = await prisma.report.findMany({
      where: { ...(status ? { status } : {}), ...(type ? { type } : {}), ...(targetUserId ? { targetUserId } : {}) },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: limit + 1,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
      include: {
        reporter: { select: miniUserSelect },
        targetUser: { select: { ...miniUserSelect, status: true, scamReportCount: true } },
        listing: { select: { id: true, title: true, status: true } },
        trade: { select: { id: true, status: true } },
        resolvedBy: { select: { username: true } },
      },
    });
    res.json(paginate(rows, limit));
  },
);

adminRouter.patch(
  '/reports/:id',
  validate({
    params: z.object({ id: zId }),
    body: z.object({
      status: z.enum(['REVIEWING', 'RESOLVED', 'REJECTED']),
      resolution: zLongText(0, 1000).optional(),
      confirmScam: z.boolean().default(false),
      removeListing: z.boolean().default(false),
    }),
  }),
  async (req, res) => {
    const { id } = req.valid!.params;
    const { status, resolution, confirmScam, removeListing } = req.valid!.body;
    const report = await prisma.report.findUnique({ where: { id } });
    if (!report) throw notFound('Rapor');
    const done = status === 'RESOLVED' || status === 'REJECTED';
    await prisma.report.update({
      where: { id },
      data: { status, resolution, resolvedById: done ? me(req).id : null, resolvedAt: done ? new Date() : null },
    });
    if (confirmScam && report.targetUserId) {
      await prisma.user.update({ where: { id: report.targetUserId }, data: { scamReportCount: { increment: 1 } } });
      await recomputeUser(report.targetUserId);
    }
    if (removeListing && report.listingId) {
      await prisma.listing.update({ where: { id: report.listingId }, data: { status: 'REMOVED', removedReason: resolution || 'Rapor sonucu kaldırıldı' } });
    }
    if (done) {
      void notify({
        userId: report.reporterId,
        type: 'SYSTEM',
        title: status === 'RESOLVED' ? 'Raporun sonuçlandı ✔️' : 'Raporun incelendi',
        body: resolution || (status === 'RESOLVED' ? 'Gerekli işlem yapıldı. Teşekkürler!' : 'Kural ihlali tespit edilmedi.'),
        data: { reportId: id },
      });
    }
    await audit(req, 'report.update', 'Report', id, { status, confirmScam, removeListing });
    res.json({ ok: true });
  },
);

/** Anlaşmazlıklı işlemi sonuçlandır */
adminRouter.post(
  '/trades/:id/resolve',
  validate({ params: z.object({ id: zId }), body: z.object({ outcome: z.enum(['COMPLETED', 'CANCELLED']), note: zText(3, 300) }) }),
  async (req, res) => {
    const { id } = req.valid!.params;
    const { outcome, note } = req.valid!.body;
    const trade = await prisma.trade.update({ where: { id }, data: { status: outcome, cancelReason: outcome === 'CANCELLED' ? note : null, completedAt: outcome === 'COMPLETED' ? new Date() : null } });
    for (const uid of [trade.partyAId, trade.partyBId]) {
      void notify({ userId: uid, type: 'TRADE_UPDATE', title: 'Anlaşmazlık sonuçlandı', body: note, data: { tradeId: id } });
    }
    await audit(req, 'trade.resolve', 'Trade', id, { outcome, note });
    res.json(trade);
  },
);

// ─────────────────────────── Sistem ───────────────────────────

adminRouter.get('/audit', adminOnly, validate({ query: z.object({ ...pageQ, action: z.string().max(60).optional() }) }), async (req, res) => {
  const { cursor, limit, action } = req.valid!.query;
  const rows = await prisma.auditLog.findMany({
    where: action ? { action: { startsWith: action } } : {},
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    take: limit + 1,
    ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    include: { actor: { select: { username: true } } },
  });
  res.json(paginate(rows, limit));
});

/** Tüm kullanıcılara duyuru (toplu, parça parça) */
adminRouter.post('/broadcast', adminOnly, validate({ body: z.object({ title: zText(3, 80), body: zLongText(3, 400) }) }), async (req, res) => {
  const { title, body } = req.valid!.body;
  let cursor: string | undefined;
  let sent = 0;
  for (;;) {
    const batch = await prisma.user.findMany({ where: { status: 'ACTIVE' }, select: { id: true }, take: 500, orderBy: { id: 'asc' }, ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}) });
    if (!batch.length) break;
    await prisma.notification.createMany({ data: batch.map((u) => ({ userId: u.id, type: 'SYSTEM' as const, title, body })) });
    sent += batch.length;
    cursor = batch[batch.length - 1]!.id;
  }
  await audit(req, 'system.broadcast', undefined, undefined, { title, sent });
  res.json({ sent });
});

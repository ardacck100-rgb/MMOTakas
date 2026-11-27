import type { Prisma, TradeStatus } from '@prisma/client';
import { prisma } from '../../lib/prisma.js';
import { badRequest, conflict, forbidden, notFound } from '../../lib/errors.js';
import { miniUserSelect } from '../../lib/selects.js';
import { emitToUser } from '../../realtime/bus.js';
import { notify } from '../notifications/notification.service.js';
import { sendMessage } from '../chat/chat.service.js';
import { XP, addXp, recomputeUser } from '../trust/trust.service.js';
import { offerInclude } from '../offers/offer.service.js';

const tradeInclude = {
  partyA: { select: miniUserSelect },
  partyB: { select: miniUserSelect },
  offer: { include: { items: true } },
  listing: {
    select: {
      id: true,
      title: true,
      price: true,
      currency: true,
      game: { select: { id: true, name: true, iconUrl: true, color: true } },
      media: { take: 1, orderBy: { sortOrder: 'asc' }, select: { thumbUrl: true, url: true } },
    },
  },
  reviews: { select: { id: true, authorId: true, rating: true, comment: true, createdAt: true } },
} satisfies Prisma.TradeInclude;

async function loadForParty(userId: string, id: string, isStaff = false) {
  const trade = await prisma.trade.findUnique({ where: { id }, include: tradeInclude });
  if (!trade) throw notFound('İşlem');
  if (!isStaff && trade.partyAId !== userId && trade.partyBId !== userId) throw forbidden();
  return trade;
}

const otherParty = (t: { partyAId: string; partyBId: string }, userId: string) => (t.partyAId === userId ? t.partyBId : t.partyAId);

function emitTrade(trade: { id: string; partyAId: string; partyBId: string }, payload: unknown) {
  emitToUser(trade.partyAId, 'trade:update', payload);
  emitToUser(trade.partyBId, 'trade:update', payload);
}

export async function listTrades(userId: string, status?: TradeStatus, cursor?: string, limit = 20) {
  const rows = await prisma.trade.findMany({
    where: { OR: [{ partyAId: userId }, { partyBId: userId }], ...(status ? { status } : {}) },
    orderBy: [{ updatedAt: 'desc' }, { id: 'desc' }],
    take: limit + 1,
    ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    include: tradeInclude,
  });
  const hasMore = rows.length > limit;
  const items = hasMore ? rows.slice(0, limit) : rows;
  return { items, nextCursor: hasMore ? items[items.length - 1]!.id : null };
}

export const getTrade = loadForParty;

/** İki taraf da onayladığında işlem tamamlanır. */
export async function confirmTrade(userId: string, id: string) {
  const trade = await loadForParty(userId, id);
  if (trade.status !== 'IN_PROGRESS') throw conflict('İşlem devam etmiyor');
  const isA = trade.partyAId === userId;
  if ((isA && trade.partyAConfirmed) || (!isA && trade.partyBConfirmed)) throw conflict('Zaten onayladınız');

  const bothConfirmed = isA ? trade.partyBConfirmed : trade.partyAConfirmed;
  const updated = await prisma.$transaction(async (tx) => {
    const t = await tx.trade.update({
      where: { id },
      data: {
        ...(isA ? { partyAConfirmed: true } : { partyBConfirmed: true }),
        ...(bothConfirmed ? { status: 'COMPLETED', completedAt: new Date() } : {}),
      },
      include: tradeInclude,
    });
    if (bothConfirmed) {
      await tx.user.updateMany({ where: { id: { in: [t.partyAId, t.partyBId] } }, data: { completedTrades: { increment: 1 } } });
      if (t.listingId) {
        const l = await tx.listing.findUnique({ where: { id: t.listingId }, select: { status: true, gameId: true, quantity: true } });
        if (l && ['ACTIVE', 'RESERVED'].includes(l.status)) {
          await tx.listing.update({ where: { id: t.listingId }, data: { status: 'SOLD' } });
          await tx.game.update({ where: { id: l.gameId }, data: { listingCount: { decrement: 1 } } });
        }
      }
    }
    return t;
  });

  emitTrade(updated, updated);
  const other = otherParty(updated, userId);
  if (bothConfirmed) {
    if (updated.conversationId)
      await sendMessage(updated.conversationId, userId, { type: 'SYSTEM', body: '🏁 İşlem tamamlandı! Lütfen karşı tarafı değerlendirin.', meta: { tradeId: id } }, { system: true });
    for (const uid of [updated.partyAId, updated.partyBId]) {
      void notify({ userId: uid, type: 'TRADE_COMPLETED', title: 'İşlem tamamlandı ✅', body: 'Karşı tarafı puanlamayı unutma!', data: { tradeId: id } });
      void addXp(uid, XP.TRADE_COMPLETED);
    }
  } else {
    void notify({ userId: other, type: 'TRADE_UPDATE', title: 'Karşı taraf işlemi onayladı', body: 'Teslimatı aldıysan sen de onayla.', data: { tradeId: id } });
  }
  return updated;
}

export async function cancelTrade(userId: string, id: string, reason: string) {
  const trade = await loadForParty(userId, id);
  if (trade.status !== 'IN_PROGRESS') throw conflict('Bu işlem iptal edilemez');
  if (trade.partyAConfirmed && trade.partyBConfirmed) throw conflict('Tamamlanmış işlem iptal edilemez');
  const updated = await prisma.$transaction(async (tx) => {
    const t = await tx.trade.update({ where: { id }, data: { status: 'CANCELLED', cancelReason: reason }, include: tradeInclude });
    if (t.listingId) await tx.listing.updateMany({ where: { id: t.listingId, status: 'RESERVED' }, data: { status: 'ACTIVE' } });
    return t;
  });
  emitTrade(updated, updated);
  if (updated.conversationId)
    await sendMessage(updated.conversationId, userId, { type: 'SYSTEM', body: `❌ İşlem iptal edildi: ${reason}`, meta: { tradeId: id } }, { system: true });
  void notify({ userId: otherParty(updated, userId), type: 'TRADE_UPDATE', title: 'İşlem iptal edildi', body: reason, data: { tradeId: id } });
  return updated;
}

/** Anlaşmazlık: işlemi dondurur ve moderasyona dolandırıcılık raporu açar. */
export async function disputeTrade(userId: string, id: string, reason: string, evidence: string[] = []) {
  const trade = await loadForParty(userId, id);
  if (!['IN_PROGRESS', 'COMPLETED'].includes(trade.status)) throw conflict('Bu işlem için anlaşmazlık açılamaz');
  const other = otherParty(trade, userId);
  const updated = await prisma.$transaction(async (tx) => {
    const t = await tx.trade.update({ where: { id }, data: { status: 'DISPUTED' }, include: tradeInclude });
    await tx.report.create({ data: { reporterId: userId, targetUserId: other, tradeId: id, type: 'SCAM', reason, evidence } });
    return t;
  });
  emitTrade(updated, updated);
  void notify({ userId: other, type: 'TRADE_UPDATE', title: 'İşlemde anlaşmazlık bildirildi', body: 'Moderatörler işlemi inceleyecek.', data: { tradeId: id } });
  return updated;
}

// ─────────────────────────── Yorumlar ───────────────────────────

export async function reviewTrade(
  userId: string,
  id: string,
  input: { rating: number; comment?: string; reportScam?: boolean; scamReason?: string },
) {
  const trade = await loadForParty(userId, id);
  if (!['COMPLETED', 'DISPUTED'].includes(trade.status)) throw badRequest('Sadece tamamlanan işlemler değerlendirilebilir');
  if (trade.reviews.some((r) => r.authorId === userId)) throw conflict('Bu işlemi zaten değerlendirdiniz');
  const targetId = otherParty(trade, userId);

  const review = await prisma.$transaction(async (tx) => {
    const r = await tx.review.create({ data: { tradeId: id, authorId: userId, targetId, rating: input.rating, comment: input.comment } });
    const agg = await tx.review.aggregate({ where: { targetId }, _avg: { rating: true }, _count: true });
    await tx.user.update({ where: { id: targetId }, data: { ratingAvg: Math.round((agg._avg.rating ?? 0) * 100) / 100, ratingCount: agg._count } });
    if (input.reportScam) {
      await tx.report.create({
        data: { reporterId: userId, targetUserId: targetId, tradeId: id, type: 'SCAM', reason: input.scamReason || input.comment || 'Dolandırıcılık bildirimi' },
      });
    }
    return r;
  });

  void addXp(userId, XP.REVIEW_GIVEN);
  if (input.rating === 5) void addXp(targetId, XP.REVIEW_5_STAR_RECEIVED);
  else void recomputeUser(targetId);
  void notify({
    userId: targetId,
    type: 'REVIEW',
    title: `${'⭐'.repeat(input.rating)} yeni değerlendirme`,
    body: input.comment?.slice(0, 120) || 'Bir işlemin değerlendirildi.',
    data: { tradeId: id, reviewId: review.id },
  });
  return review;
}

export { offerInclude };

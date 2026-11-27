import type { OfferStatus, Prisma } from '@prisma/client';
import { prisma } from '../../lib/prisma.js';
import { badRequest, conflict, forbidden, notFound } from '../../lib/errors.js';
import { miniUserSelect } from '../../lib/selects.js';
import { emitToUser } from '../../realtime/bus.js';
import { notify } from '../notifications/notification.service.js';
import { getOrCreateDirect, sendMessage } from '../chat/chat.service.js';
import { env } from '../../config/env.js';

export interface OfferLine {
  listingId?: string | null;
  description: string;
  quantity: number;
  amount?: number | null;
}

export interface CreateOfferInput {
  listingId?: string | null;
  toUserId?: string | null;
  give: OfferLine[];
  want: OfferLine[];
  message?: string;
  expiresInHours?: number;
}

export const offerInclude = {
  fromUser: { select: miniUserSelect },
  toUser: { select: miniUserSelect },
  listing: {
    select: {
      id: true,
      title: true,
      price: true,
      currency: true,
      status: true,
      type: true,
      game: { select: { id: true, name: true, iconUrl: true, color: true } },
      media: { take: 1, orderBy: { sortOrder: 'asc' }, select: { thumbUrl: true, url: true } },
    },
  },
  items: { include: { listing: { select: { id: true, title: true, media: { take: 1, select: { thumbUrl: true } } } } } },
  trade: { select: { id: true, status: true } },
} satisfies Prisma.TradeOfferInclude;

const MAX_PENDING_PER_PAIR = 3;

async function validateLines(lines: OfferLine[], ownerId: string, label: string) {
  for (const line of lines) {
    if (!line.listingId) continue;
    const l = await prisma.listing.findUnique({ where: { id: line.listingId }, select: { sellerId: true, status: true } });
    if (!l || l.sellerId !== ownerId) throw badRequest(`${label}: ilan karşılık gelen kullanıcıya ait olmalı`);
    if (l.status !== 'ACTIVE') throw badRequest(`${label}: ilan aktif değil`);
  }
}

export async function createOffer(fromUserId: string, input: CreateOfferInput, parentOfferId?: string) {
  if (!input.give.length && !input.want.length) throw badRequest('Teklif en az bir kalem içermeli');

  let toUserId = input.toUserId ?? null;
  if (input.listingId) {
    const listing = await prisma.listing.findUnique({ where: { id: input.listingId }, select: { sellerId: true, status: true, title: true } });
    if (!listing) throw notFound('İlan');
    if (listing.status !== 'ACTIVE' && !parentOfferId) throw badRequest('Bu ilan teklif kabul etmiyor');
    if (!parentOfferId) toUserId = listing.sellerId;
  }
  if (!toUserId) throw badRequest('Teklifin alıcısı belirtilmeli');
  if (toUserId === fromUserId) throw badRequest('Kendinize teklif gönderemezsiniz');

  const target = await prisma.user.findUnique({ where: { id: toUserId }, select: { status: true } });
  if (!target || target.status !== 'ACTIVE') throw badRequest('Bu kullanıcıya teklif gönderilemez');

  const pending = await prisma.tradeOffer.count({ where: { fromUserId, toUserId, status: 'PENDING' } });
  if (pending >= MAX_PENDING_PER_PAIR) throw conflict('Bu kullanıcıya bekleyen çok fazla teklifiniz var');

  await validateLines(input.give, fromUserId, 'Vereceklerim');
  await validateLines(input.want, toUserId, 'İstediklerim');

  const hours = Math.min(168, Math.max(1, input.expiresInHours ?? env.OFFER_DEFAULT_HOURS));
  const offer = await prisma.tradeOffer.create({
    data: {
      listingId: input.listingId ?? null,
      fromUserId,
      toUserId,
      message: input.message,
      parentOfferId: parentOfferId ?? null,
      expiresAt: new Date(Date.now() + hours * 3_600_000),
      items: {
        create: [
          ...input.give.map((l) => ({ side: 'GIVE' as const, listingId: l.listingId ?? null, description: l.description, quantity: l.quantity, amount: l.amount ?? null })),
          ...input.want.map((l) => ({ side: 'WANT' as const, listingId: l.listingId ?? null, description: l.description, quantity: l.quantity, amount: l.amount ?? null })),
        ],
      },
    },
    include: offerInclude,
  });

  // Teklifi taraflar arasındaki özel sohbete kart olarak düş
  const conv = await getOrCreateDirect(fromUserId, toUserId, input.listingId ?? null);
  await sendMessage(
    conv.id,
    fromUserId,
    { type: 'OFFER', body: input.message ?? '', meta: { offerId: offer.id, status: offer.status } },
    { system: true },
  );

  emitToUser(toUserId, 'offer:update', offer);
  void notify({
    userId: toUserId,
    type: 'NEW_OFFER',
    title: parentOfferId ? 'Karşı teklif aldın 🔁' : 'Yeni takas teklifi! 🤝',
    body: `${offer.fromUser.displayName}${offer.listing ? ` • ${offer.listing.title}` : ''}`,
    data: { offerId: offer.id, conversationId: conv.id },
  });
  return offer;
}

export async function listOffers(userId: string, box: 'incoming' | 'outgoing' | 'all', status?: OfferStatus, cursor?: string, limit = 20) {
  const where: Prisma.TradeOfferWhereInput = {
    ...(box === 'incoming' ? { toUserId: userId } : box === 'outgoing' ? { fromUserId: userId } : { OR: [{ toUserId: userId }, { fromUserId: userId }] }),
    ...(status ? { status } : {}),
  };
  const rows = await prisma.tradeOffer.findMany({
    where,
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    take: limit + 1,
    ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    include: offerInclude,
  });
  const hasMore = rows.length > limit;
  const items = hasMore ? rows.slice(0, limit) : rows;
  return { items, nextCursor: hasMore ? items[items.length - 1]!.id : null };
}

export async function getOffer(userId: string, id: string, isStaff = false) {
  const offer = await prisma.tradeOffer.findUnique({ where: { id }, include: { ...offerInclude, parentOffer: { select: { id: true, status: true } } } });
  if (!offer) throw notFound('Teklif');
  if (!isStaff && offer.fromUserId !== userId && offer.toUserId !== userId) throw forbidden();
  return offer;
}

async function loadPending(id: string) {
  const offer = await prisma.tradeOffer.findUnique({ where: { id } });
  if (!offer) throw notFound('Teklif');
  if (offer.status !== 'PENDING') throw conflict('Bu teklif artık beklemede değil');
  if (offer.expiresAt < new Date()) {
    await prisma.tradeOffer.update({ where: { id }, data: { status: 'EXPIRED' } });
    throw conflict('Teklifin süresi dolmuş');
  }
  return offer;
}

async function broadcast(offerId: string, title: string, body: string, notifyUserId: string) {
  const offer = await prisma.tradeOffer.findUniqueOrThrow({ where: { id: offerId }, include: offerInclude });
  emitToUser(offer.fromUserId, 'offer:update', offer);
  emitToUser(offer.toUserId, 'offer:update', offer);
  void notify({ userId: notifyUserId, type: 'OFFER_UPDATE', title, body, data: { offerId, tradeId: offer.trade?.id } });
  return offer;
}

export async function acceptOffer(userId: string, id: string) {
  const offer = await loadPending(id);
  if (offer.toUserId !== userId) throw forbidden('Sadece teklifi alan kişi kabul edebilir');

  const conv = await getOrCreateDirect(offer.fromUserId, offer.toUserId, offer.listingId);
  // Yarış durumuna karşı: koşullu güncelleme ile tek kabul garantisi
  const trade = await prisma.$transaction(async (tx) => {
    const updated = await tx.tradeOffer.updateMany({ where: { id, status: 'PENDING' }, data: { status: 'ACCEPTED', respondedAt: new Date() } });
    if (updated.count !== 1) throw conflict('Teklif zaten yanıtlanmış');
    const t = await tx.trade.create({
      data: { offerId: id, listingId: offer.listingId, partyAId: offer.fromUserId, partyBId: offer.toUserId, conversationId: conv.id },
    });
    if (offer.listingId) {
      await tx.listing.updateMany({ where: { id: offer.listingId, status: 'ACTIVE', type: { not: 'BUY' } }, data: { status: 'RESERVED' } });
    }
    return t;
  });

  await sendMessage(conv.id, userId, { type: 'SYSTEM', body: '✅ Teklif kabul edildi. İşlem başladı — teslimatı tamamlayınca iki taraf da onaylamalı.', meta: { tradeId: trade.id, offerId: id } }, { system: true });
  await broadcast(id, 'Teklifin kabul edildi! 🎉', 'İşlem başladı. Teslimat sonrası işlemi onaylamayı unutma.', offer.fromUserId);
  return trade;
}

export async function rejectOffer(userId: string, id: string) {
  const offer = await loadPending(id);
  if (offer.toUserId !== userId) throw forbidden();
  await prisma.tradeOffer.update({ where: { id }, data: { status: 'REJECTED', respondedAt: new Date() } });
  return broadcast(id, 'Teklifin reddedildi', 'Karşı taraf teklifini kabul etmedi.', offer.fromUserId);
}

export async function cancelOffer(userId: string, id: string) {
  const offer = await loadPending(id);
  if (offer.fromUserId !== userId) throw forbidden();
  await prisma.tradeOffer.update({ where: { id }, data: { status: 'CANCELLED', respondedAt: new Date() } });
  return broadcast(id, 'Teklif geri çekildi', 'Sana gönderilen bir teklif iptal edildi.', offer.toUserId);
}

export async function counterOffer(userId: string, id: string, input: Omit<CreateOfferInput, 'listingId' | 'toUserId'>) {
  const offer = await loadPending(id);
  if (offer.toUserId !== userId) throw forbidden();
  await prisma.tradeOffer.update({ where: { id }, data: { status: 'COUNTERED', respondedAt: new Date() } });
  await broadcast(id, 'Teklifine karşı teklif geldi', 'Detayları görmek için dokun.', offer.fromUserId);
  return createOffer(userId, { ...input, listingId: offer.listingId, toUserId: offer.fromUserId }, id);
}

/** Zamanlanmış görev: süresi dolan teklifleri kapatır */
export async function expireOffers() {
  const expired = await prisma.tradeOffer.findMany({
    where: { status: 'PENDING', expiresAt: { lt: new Date() } },
    select: { id: true, fromUserId: true },
    take: 500,
  });
  if (!expired.length) return 0;
  await prisma.tradeOffer.updateMany({ where: { id: { in: expired.map((e) => e.id) }, status: 'PENDING' }, data: { status: 'EXPIRED' } });
  for (const e of expired) {
    void notify({ userId: e.fromUserId, type: 'OFFER_UPDATE', title: 'Teklifinin süresi doldu', body: 'Yanıt alınamadı.', data: { offerId: e.id }, push: false });
  }
  return expired.length;
}

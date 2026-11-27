import { Prisma, type ListingStatus, type ListingType } from '@prisma/client';
import { prisma } from '../../lib/prisma.js';
import { badRequest, forbidden, notFound, tooMany } from '../../lib/errors.js';
import { listingCardInclude, publicUserSelect, toPublicUser } from '../../lib/selects.js';
import { isOwnUpload } from '../../lib/storage.js';
import { validateAttributes } from '../games/attributes.js';
import { notify, notifyMany } from '../notifications/notification.service.js';
import { XP, addXp } from '../trust/trust.service.js';
import { env } from '../../config/env.js';

export interface ListingInput {
  gameId: string;
  serverId?: string | null;
  categoryId?: string | null;
  itemId?: string | null;
  type: ListingType;
  title: string;
  description?: string;
  upgradeLevel?: number | null;
  quantity: number;
  price?: number | null;
  currency: string;
  acceptsTrade: boolean;
  tradeWants?: string | null;
  attributes?: Record<string, unknown>;
  media?: { url: string; thumbUrl?: string; type: 'IMAGE' | 'VIDEO'; width?: number; height?: number }[];
}

export interface SearchQuery {
  q?: string;
  gameId?: string;
  gameSlug?: string;
  serverId?: string;
  categoryId?: string;
  categorySlug?: string;
  itemId?: string;
  sellerId?: string;
  type?: ListingType;
  acceptsTrade?: boolean;
  minPrice?: number;
  maxPrice?: number;
  minUpgrade?: number;
  maxUpgrade?: number;
  status?: ListingStatus;
  sort: 'newest' | 'price_asc' | 'price_desc' | 'popular';
  cursor?: string;
  limit: number;
  following?: boolean;
}

/** Oyun / sunucu / kategori / item tutarlılığını doğrular ve kategori alanlarını temizler */
async function resolveRefs(input: Pick<ListingInput, 'gameId' | 'serverId' | 'categoryId' | 'itemId' | 'attributes' | 'upgradeLevel'>) {
  const game = await prisma.game.findFirst({ where: { id: input.gameId, isActive: true } });
  if (!game) throw badRequest('Geçersiz oyun');
  if (input.serverId) {
    const s = await prisma.server.findFirst({ where: { id: input.serverId, gameId: game.id, isActive: true } });
    if (!s) throw badRequest('Sunucu bu oyuna ait değil');
  }
  let attributes: Record<string, unknown> = {};
  let upgradeLevel = input.upgradeLevel ?? null;
  if (input.categoryId) {
    const c = await prisma.category.findFirst({
      where: { id: input.categoryId, isActive: true, OR: [{ gameId: game.id }, { gameId: null }] },
    });
    if (!c) throw badRequest('Kategori bu oyuna ait değil');
    attributes = validateAttributes(c.fields, input.attributes);
    if (!c.hasUpgrade) upgradeLevel = null;
  }
  if (input.itemId) {
    const it = await prisma.item.findFirst({ where: { id: input.itemId, gameId: game.id } });
    if (!it) throw badRequest('Item bu oyuna ait değil');
    if (upgradeLevel !== null && it.maxUpgrade !== null && upgradeLevel > it.maxUpgrade)
      throw badRequest(`Bu item en fazla +${it.maxUpgrade} olabilir`);
  }
  return { attributes, upgradeLevel };
}

function validateMedia(media: ListingInput['media']) {
  if (!media) return [];
  if (media.filter((m) => m.type === 'VIDEO').length > 1) throw badRequest('En fazla 1 video ekleyebilirsiniz');
  for (const m of media) {
    if (!isOwnUpload(m.url) || (m.thumbUrl && !isOwnUpload(m.thumbUrl))) throw badRequest('Medya yalnızca platforma yüklenmiş olmalı');
  }
  return media.map((m, i) => ({ ...m, sortOrder: i }));
}

function validateBusiness(input: Pick<ListingInput, 'type' | 'price' | 'acceptsTrade'>) {
  if (input.type === 'SELL' && (input.price === null || input.price === undefined) && !input.acceptsTrade)
    throw badRequest('Satılık ilan için fiyat girin veya takas kabul edin');
  if (input.type === 'TRADE' && !input.acceptsTrade) input.acceptsTrade = true;
}

export async function createListing(sellerId: string, input: ListingInput) {
  validateBusiness(input);
  const { attributes, upgradeLevel } = await resolveRefs(input);
  const media = validateMedia(input.media);

  const activeCount = await prisma.listing.count({ where: { sellerId, status: { in: ['ACTIVE', 'PENDING_REVIEW'] } } });
  if (activeCount >= 200) throw tooMany('Aynı anda en fazla 200 aktif ilanınız olabilir');

  const seller = await prisma.user.findUniqueOrThrow({ where: { id: sellerId }, select: { trustScore: true, displayName: true } });
  // Çok düşük güvenli hesapların ilanları moderasyon kuyruğuna düşer (anti-scam)
  const status: ListingStatus = seller.trustScore < 5 ? 'PENDING_REVIEW' : 'ACTIVE';

  const listing = await prisma.$transaction(async (tx) => {
    const l = await tx.listing.create({
      data: {
        sellerId,
        gameId: input.gameId,
        serverId: input.serverId ?? null,
        categoryId: input.categoryId ?? null,
        itemId: input.itemId ?? null,
        type: input.type,
        status,
        title: input.title,
        description: input.description ?? '',
        upgradeLevel,
        quantity: input.quantity,
        price: input.price ?? null,
        currency: input.currency,
        acceptsTrade: input.acceptsTrade,
        tradeWants: input.tradeWants ?? null,
        attributes: attributes as Prisma.InputJsonValue,
        expiresAt: new Date(Date.now() + env.LISTING_TTL_DAYS * 86_400_000),
        media: { create: media },
      },
      include: listingCardInclude,
    });
    if (l.price !== null) await tx.priceHistory.create({ data: { listingId: l.id, price: l.price } });
    await tx.game.update({ where: { id: input.gameId }, data: { listingCount: { increment: 1 } } });
    return l;
  });

  void addXp(sellerId, XP.LISTING_CREATED);
  if (status === 'ACTIVE') {
    // Satıcıyı takip edenlere bildirim (en fazla 500 takipçi — büyük hesaplar için kuyruk sistemi önerilir)
    const followers = await prisma.userFollow.findMany({ where: { followingId: sellerId }, select: { followerId: true }, take: 500 });
    void notifyMany(
      followers.map((f) => f.followerId),
      { type: 'SYSTEM', title: `${seller.displayName} yeni ilan ekledi`, body: listing.title, data: { listingId: listing.id }, push: false },
    );
  }
  return listing;
}

export async function updateListing(userId: string, id: string, input: Partial<ListingInput>, isStaff = false) {
  const current = await prisma.listing.findUnique({ where: { id } });
  if (!current) throw notFound('İlan');
  if (current.sellerId !== userId && !isStaff) throw forbidden();
  if (['SOLD', 'REMOVED'].includes(current.status)) throw badRequest('Satılmış veya kaldırılmış ilan düzenlenemez');

  const merged = {
    gameId: current.gameId,
    serverId: input.serverId !== undefined ? input.serverId : current.serverId,
    categoryId: input.categoryId !== undefined ? input.categoryId : current.categoryId,
    itemId: input.itemId !== undefined ? input.itemId : current.itemId,
    attributes: input.attributes ?? (current.attributes as Record<string, unknown>),
    upgradeLevel: input.upgradeLevel !== undefined ? input.upgradeLevel : current.upgradeLevel,
    type: input.type ?? current.type,
    price: input.price !== undefined ? input.price : current.price?.toNumber() ?? null,
    acceptsTrade: input.acceptsTrade ?? current.acceptsTrade,
  };
  validateBusiness(merged);
  const { attributes, upgradeLevel } = await resolveRefs(merged);
  const media = input.media ? validateMedia(input.media) : undefined;

  const oldPrice = current.price?.toNumber() ?? null;
  const newPrice = merged.price ?? null;
  const priceChanged = input.price !== undefined && newPrice !== oldPrice;

  const listing = await prisma.$transaction(async (tx) => {
    if (media) await tx.listingMedia.deleteMany({ where: { listingId: id } });
    const l = await tx.listing.update({
      where: { id },
      data: {
        serverId: merged.serverId,
        categoryId: merged.categoryId,
        itemId: merged.itemId,
        type: merged.type,
        title: input.title,
        description: input.description,
        upgradeLevel,
        quantity: input.quantity,
        price: newPrice,
        currency: input.currency,
        acceptsTrade: merged.acceptsTrade,
        tradeWants: input.tradeWants,
        attributes: attributes as Prisma.InputJsonValue,
        ...(media ? { media: { create: media } } : {}),
      },
      include: listingCardInclude,
    });
    if (priceChanged && newPrice !== null) await tx.priceHistory.create({ data: { listingId: id, price: newPrice } });
    return l;
  });

  if (priceChanged && newPrice !== null) {
    const favs = await prisma.favorite.findMany({ where: { listingId: id, NOT: { userId } }, select: { userId: true } });
    const dropped = oldPrice !== null && newPrice < oldPrice;
    void notifyMany(
      favs.map((f) => f.userId),
      {
        type: 'PRICE_CHANGE',
        title: dropped ? 'Favori ilanında fiyat düştü! 📉' : 'Favori ilanında fiyat değişti',
        body: `${listing.title}: ${oldPrice ?? '—'} → ${newPrice} ${listing.currency}`,
        data: { listingId: id, oldPrice, newPrice },
      },
    );
  }
  return listing;
}

export async function setListingStatus(userId: string, id: string, status: 'ACTIVE' | 'RESERVED' | 'SOLD' | 'REMOVED') {
  const l = await prisma.listing.findUnique({ where: { id } });
  if (!l) throw notFound('İlan');
  if (l.sellerId !== userId) throw forbidden();
  if (l.status === 'REMOVED' && l.removedReason) throw forbidden('Moderasyon tarafından kaldırılan ilan yeniden açılamaz');
  if (l.status === 'PENDING_REVIEW' && status === 'ACTIVE') throw badRequest('İlan moderasyon onayı bekliyor');
  const reactivating = status === 'ACTIVE' && l.status === 'EXPIRED';
  const updated = await prisma.listing.update({
    where: { id },
    data: {
      status,
      ...(reactivating ? { expiresAt: new Date(Date.now() + env.LISTING_TTL_DAYS * 86_400_000), bumpedAt: new Date() } : {}),
    },
  });
  if (status === 'REMOVED' || status === 'SOLD') {
    if (['ACTIVE', 'RESERVED', 'PENDING_REVIEW'].includes(l.status))
      await prisma.game.update({ where: { id: l.gameId }, data: { listingCount: { decrement: 1 } } }).catch(() => undefined);
  }
  return updated;
}

const BUMP_COOLDOWN_MS = 24 * 3_600_000;

export async function bumpListing(userId: string, id: string) {
  const l = await prisma.listing.findUnique({ where: { id } });
  if (!l) throw notFound('İlan');
  if (l.sellerId !== userId) throw forbidden();
  if (l.status !== 'ACTIVE') throw badRequest('Sadece aktif ilanlar öne çıkarılabilir');
  const wait = l.bumpedAt.getTime() + BUMP_COOLDOWN_MS - Date.now();
  if (wait > 0) throw tooMany(`İlanı ${Math.ceil(wait / 3_600_000)} saat sonra tekrar yukarı taşıyabilirsiniz`);
  return prisma.listing.update({
    where: { id },
    data: { bumpedAt: new Date(), expiresAt: new Date(Date.now() + env.LISTING_TTL_DAYS * 86_400_000) },
  });
}

export async function searchListings(query: SearchQuery, viewerId?: string) {
  const where: Prisma.ListingWhereInput = {
    status: query.status ?? 'ACTIVE',
    ...(query.gameId ? { gameId: query.gameId } : {}),
    ...(query.gameSlug ? { game: { slug: query.gameSlug } } : {}),
    ...(query.serverId ? { serverId: query.serverId } : {}),
    ...(query.categoryId ? { categoryId: query.categoryId } : {}),
    ...(query.categorySlug ? { category: { slug: query.categorySlug } } : {}),
    ...(query.itemId ? { itemId: query.itemId } : {}),
    ...(query.sellerId ? { sellerId: query.sellerId } : {}),
    ...(query.type ? { type: query.type } : {}),
    ...(query.acceptsTrade !== undefined ? { acceptsTrade: query.acceptsTrade } : {}),
  };
  const and: Prisma.ListingWhereInput[] = [];
  if (query.q) {
    const terms = query.q.split(/\s+/).filter(Boolean).slice(0, 5);
    for (const t of terms) {
      and.push({
        OR: [
          { title: { contains: t, mode: 'insensitive' } },
          { item: { name: { contains: t, mode: 'insensitive' } } },
          { description: { contains: t, mode: 'insensitive' } },
        ],
      });
    }
  }
  if (query.minPrice !== undefined || query.maxPrice !== undefined) {
    and.push({ price: { ...(query.minPrice !== undefined ? { gte: query.minPrice } : {}), ...(query.maxPrice !== undefined ? { lte: query.maxPrice } : {}) } });
  }
  if (query.minUpgrade !== undefined || query.maxUpgrade !== undefined) {
    and.push({
      upgradeLevel: {
        ...(query.minUpgrade !== undefined ? { gte: query.minUpgrade } : {}),
        ...(query.maxUpgrade !== undefined ? { lte: query.maxUpgrade } : {}),
      },
    });
  }
  if (query.following && viewerId) {
    const [games, users] = await Promise.all([
      prisma.gameFollow.findMany({ where: { userId: viewerId }, select: { gameId: true } }),
      prisma.userFollow.findMany({ where: { followerId: viewerId }, select: { followingId: true } }),
    ]);
    and.push({ OR: [{ gameId: { in: games.map((g) => g.gameId) } }, { sellerId: { in: users.map((u) => u.followingId) } }] });
  }
  if (and.length) where.AND = and;

  const orderBy: Prisma.ListingOrderByWithRelationInput[] =
    query.sort === 'price_asc'
      ? [{ price: { sort: 'asc', nulls: 'last' } }, { id: 'desc' }]
      : query.sort === 'price_desc'
        ? [{ price: { sort: 'desc', nulls: 'last' } }, { id: 'desc' }]
        : query.sort === 'popular'
          ? [{ favoriteCount: 'desc' }, { viewCount: 'desc' }, { id: 'desc' }]
          : [{ isFeatured: 'desc' }, { bumpedAt: 'desc' }, { id: 'desc' }];

  const rows = await prisma.listing.findMany({
    where,
    orderBy,
    take: query.limit + 1,
    ...(query.cursor ? { cursor: { id: query.cursor }, skip: 1 } : {}),
    include: listingCardInclude,
  });
  const hasMore = rows.length > query.limit;
  const items = hasMore ? rows.slice(0, query.limit) : rows;
  const favorited = viewerId
    ? new Set(
        (await prisma.favorite.findMany({ where: { userId: viewerId, listingId: { in: items.map((i) => i.id) } }, select: { listingId: true } })).map(
          (f) => f.listingId,
        ),
      )
    : new Set<string>();
  return {
    items: items.map((i) => ({ ...i, isFavorited: favorited.has(i.id) })),
    nextCursor: hasMore ? items[items.length - 1]!.id : null,
  };
}

// Aynı kullanıcının/IP'nin görüntülemesini 1 saat içinde tekrar saymamak için hafif bir önbellek
const viewSeen = new Map<string, number>();

export async function getListing(id: string, viewer: { id?: string; ip?: string; isStaff?: boolean }) {
  const listing = await prisma.listing.findUnique({
    where: { id },
    include: {
      ...listingCardInclude,
      seller: { select: publicUserSelect },
      media: { orderBy: { sortOrder: 'asc' } },
      category: { select: { id: true, name: true, slug: true, kind: true, icon: true, fields: true, hasUpgrade: true } },
      game: { select: { id: true, slug: true, name: true, shortName: true, iconUrl: true, color: true, currencyName: true } },
    },
  });
  if (!listing) throw notFound('İlan');
  const isOwner = viewer.id === listing.sellerId;
  if (['REMOVED', 'PENDING_REVIEW'].includes(listing.status) && !isOwner && !viewer.isStaff) throw notFound('İlan');

  const key = `${id}:${viewer.id ?? viewer.ip}`;
  const last = viewSeen.get(key);
  if (!isOwner && (!last || Date.now() - last > 3_600_000)) {
    viewSeen.set(key, Date.now());
    if (viewSeen.size > 200_000) viewSeen.clear();
    void prisma.listing.update({ where: { id }, data: { viewCount: { increment: 1 } } }).catch(() => undefined);
  }

  const [isFavorited, sellerStats] = await Promise.all([
    viewer.id ? prisma.favorite.findUnique({ where: { userId_listingId: { userId: viewer.id, listingId: id } } }).then(Boolean) : false,
    prisma.listing.count({ where: { sellerId: listing.sellerId, status: 'ACTIVE' } }),
  ]);
  return {
    ...listing,
    seller: { ...toPublicUser(listing.seller), activeListings: sellerStats },
    isFavorited,
    isOwner,
  };
}

export async function similarListings(id: string) {
  const l = await prisma.listing.findUnique({ where: { id }, select: { gameId: true, itemId: true, categoryId: true, serverId: true } });
  if (!l) throw notFound('İlan');
  return prisma.listing.findMany({
    where: {
      id: { not: id },
      status: 'ACTIVE',
      gameId: l.gameId,
      OR: [{ itemId: l.itemId ?? undefined }, { categoryId: l.categoryId ?? undefined }, { serverId: l.serverId ?? undefined }],
    },
    orderBy: { bumpedAt: 'desc' },
    take: 10,
    include: listingCardInclude,
  });
}

export async function notifyListingOwnerOfComment(listingId: string, commenterId: string, preview: string) {
  const l = await prisma.listing.findUnique({ where: { id: listingId }, select: { sellerId: true, title: true } });
  if (!l) return;
  const favs = await prisma.favorite.findMany({ where: { listingId }, select: { userId: true }, take: 500 });
  const targets = [l.sellerId, ...favs.map((f) => f.userId)].filter((u) => u !== commenterId);
  await notifyMany(targets, {
    type: 'LISTING_COMMENT',
    title: `"${l.title.slice(0, 40)}" ilanına yeni yorum`,
    body: preview.slice(0, 140),
    data: { listingId },
  });
}

export { notify };

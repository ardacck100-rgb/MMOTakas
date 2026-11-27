import type { Prisma } from '@prisma/client';

/** Herkese açık kullanıcı alanları — e-posta, telefon, şifre hash'i ASLA dahil edilmez. */
export const publicUserSelect = {
  id: true,
  username: true,
  displayName: true,
  avatarUrl: true,
  level: true,
  trustScore: true,
  ratingAvg: true,
  ratingCount: true,
  completedTrades: true,
  isVerified: true,
  role: true,
  lastSeenAt: true,
  createdAt: true,
  emailVerifiedAt: true,
  phoneVerifiedAt: true,
  badges: {
    select: { awardedAt: true, badge: { select: { code: true, name: true, icon: true, color: true, description: true } } },
    orderBy: { awardedAt: 'desc' },
    take: 6,
  },
} satisfies Prisma.UserSelect;

export const miniUserSelect = {
  id: true,
  username: true,
  displayName: true,
  avatarUrl: true,
  level: true,
  trustScore: true,
  ratingAvg: true,
  ratingCount: true,
  isVerified: true,
} satisfies Prisma.UserSelect;

type PublicUserRow = Prisma.UserGetPayload<{ select: typeof publicUserSelect }>;

/** Doğrulama tarihlerini boolean'a çevirir (tarihleri ifşa etmeden) */
export function toPublicUser(u: PublicUserRow) {
  const { emailVerifiedAt, phoneVerifiedAt, badges, ...rest } = u;
  return {
    ...rest,
    emailVerified: !!emailVerifiedAt,
    phoneVerified: !!phoneVerifiedAt,
    badges: badges.map((b) => ({ ...b.badge, awardedAt: b.awardedAt })),
  };
}

export const listingCardInclude = {
  seller: { select: miniUserSelect },
  game: { select: { id: true, slug: true, name: true, shortName: true, iconUrl: true, color: true } },
  server: { select: { id: true, name: true, slug: true } },
  category: { select: { id: true, name: true, slug: true, kind: true, icon: true } },
  item: { select: { id: true, name: true, iconUrl: true, rarity: true } },
  media: { orderBy: { sortOrder: 'asc' }, take: 1, select: { url: true, thumbUrl: true, type: true } },
} satisfies Prisma.ListingInclude;

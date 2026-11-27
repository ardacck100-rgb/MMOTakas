import { prisma } from '../../lib/prisma.js';
import { notify } from '../notifications/notification.service.js';

/** XP kaynakları */
export const XP = {
  LISTING_CREATED: 5,
  TRADE_COMPLETED: 50,
  REVIEW_GIVEN: 10,
  REVIEW_5_STAR_RECEIVED: 15,
  EMAIL_VERIFIED: 20,
  PHONE_VERIFIED: 30,
} as const;

/** Seviye eğrisi: lvl = floor(sqrt(xp/50)) + 1 → 50xp=2, 200xp=3, 450xp=4 … */
export const levelForXp = (xp: number) => Math.min(100, Math.floor(Math.sqrt(Math.max(0, xp) / 50)) + 1);
export const xpForLevel = (level: number) => (level - 1) ** 2 * 50;

interface TrustInputs {
  emailVerified: boolean;
  phoneVerified: boolean;
  isVerified: boolean;
  ratingAvg: number;
  ratingCount: number;
  completedTrades: number;
  accountAgeDays: number;
  scamReports: number;
}

/**
 * Güven Puanı (0-100). Saf fonksiyon — test edilebilir ve şeffaf.
 *  Doğrulamalar 45, işlem geçmişi 20, puanlar ±16, hesap yaşı 10; onaylı dolandırıcılık bildirimi başına -25.
 */
export function computeTrustScore(i: TrustInputs): number {
  let score = 10;
  if (i.emailVerified) score += 10;
  if (i.phoneVerified) score += 15;
  if (i.isVerified) score += 20;
  score += Math.min(20, Math.log2(i.completedTrades + 1) * 4);
  if (i.ratingCount > 0) {
    const confidence = Math.min(1, i.ratingCount / 10);
    score += (i.ratingAvg - 3) * 8 * confidence;
  }
  score += Math.min(10, i.accountAgeDays / 30);
  score -= i.scamReports * 25;
  return Math.max(0, Math.min(100, Math.round(score)));
}

type BadgeRule = { code: string; test: (u: TrustInputs & { level: number }) => boolean };

/** Otomatik verilen başarım rozetleri. Rozet tanımları (isim/ikon/renk) veritabanından gelir. */
const BADGE_RULES: BadgeRule[] = [
  { code: 'FIRST_TRADE', test: (u) => u.completedTrades >= 1 },
  { code: 'TRADER_10', test: (u) => u.completedTrades >= 10 },
  { code: 'TRADER_50', test: (u) => u.completedTrades >= 50 },
  { code: 'TRADER_100', test: (u) => u.completedTrades >= 100 },
  { code: 'TRUSTED_SELLER', test: (u) => u.ratingCount >= 10 && u.ratingAvg >= 4.7 && u.scamReports === 0 },
  { code: 'TOP_RATED', test: (u) => u.ratingCount >= 25 && u.ratingAvg >= 4.9 && u.scamReports === 0 },
  { code: 'VERIFIED_MEMBER', test: (u) => u.isVerified },
  { code: 'PHONE_VERIFIED', test: (u) => u.phoneVerified },
  { code: 'VETERAN', test: (u) => u.accountAgeDays >= 365 },
  { code: 'LEVEL_10', test: (u) => u.level >= 10 },
];

/** Kullanıcının güven puanını, seviyesini ve otomatik rozetlerini yeniden hesaplar. */
export async function recomputeUser(userId: string) {
  const u = await prisma.user.findUnique({
    where: { id: userId },
    include: { badges: { select: { badge: { select: { code: true } } } } },
  });
  if (!u) return;
  const inputs: TrustInputs = {
    emailVerified: !!u.emailVerifiedAt,
    phoneVerified: !!u.phoneVerifiedAt,
    isVerified: u.isVerified,
    ratingAvg: u.ratingAvg,
    ratingCount: u.ratingCount,
    completedTrades: u.completedTrades,
    accountAgeDays: (Date.now() - u.createdAt.getTime()) / 86_400_000,
    scamReports: u.scamReportCount,
  };
  const trustScore = computeTrustScore(inputs);
  const level = levelForXp(u.xp);
  if (trustScore !== u.trustScore || level !== u.level) {
    await prisma.user.update({ where: { id: userId }, data: { trustScore, level } });
    if (level > u.level) {
      void notify({ userId, type: 'SYSTEM', title: 'Seviye atladın! 🎉', body: `Artık ${level}. seviyedesin.`, data: { level } });
    }
  }

  const owned = new Set(u.badges.map((b) => b.badge.code));
  const earned = BADGE_RULES.filter((r) => !owned.has(r.code) && r.test({ ...inputs, level })).map((r) => r.code);
  if (!earned.length) return;
  const badges = await prisma.badge.findMany({ where: { code: { in: earned }, isAuto: true } });
  for (const b of badges) {
    await prisma.userBadge.create({ data: { userId, badgeId: b.id } }).catch(() => undefined);
    void notify({ userId, type: 'BADGE', title: 'Yeni rozet kazandın!', body: `"${b.name}" rozeti profiline eklendi.`, data: { badge: b.code } });
  }
}

export async function addXp(userId: string, amount: number) {
  await prisma.user.update({ where: { id: userId }, data: { xp: { increment: amount } } });
  await recomputeUser(userId);
}

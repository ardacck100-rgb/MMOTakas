import bcrypt from 'bcryptjs';
import type { User, VerificationType } from '@prisma/client';
import { prisma } from '../../lib/prisma.js';
import { signAccessToken } from '../../lib/jwt.js';
import { randomCode, randomToken, sha256 } from '../../lib/crypto.js';
import { badRequest, captchaRequired, conflict, forbidden, tooMany, unauthorized } from '../../lib/errors.js';
import { env } from '../../config/env.js';
import { logger } from '../../lib/logger.js';
import { captchaEnabled, verifyCaptcha } from '../../middleware/captcha.js';
import { XP, addXp, recomputeUser } from '../trust/trust.service.js';
import { invalidateUserStatus } from '../../middleware/auth.js';

const BCRYPT_ROUNDS = env.isTest ? 4 : 12;
const MAX_FAILED_LOGINS = 5;
const LOCK_MINUTES = 15;
/** Bu kadar başarısız denemeden sonra CAPTCHA zorunlu hale gelir */
const CAPTCHA_AFTER_FAILS = 2;

// Zamanlama saldırılarına karşı: kullanıcı yoksa da bcrypt karşılaştırması yapılır.
const DUMMY_HASH = bcrypt.hashSync('dummy-password-for-timing', 4);

export interface ClientMeta {
  ip?: string;
  userAgent?: string;
}

export async function issueTokens(user: Pick<User, 'id' | 'role' | 'username'>, meta: ClientMeta, family?: string) {
  const accessToken = signAccessToken({ sub: user.id, role: user.role, username: user.username });
  const refreshToken = randomToken(48);
  const session = await prisma.session.create({
    data: {
      userId: user.id,
      tokenHash: sha256(refreshToken),
      family: family ?? randomToken(12),
      ip: meta.ip,
      userAgent: meta.userAgent?.slice(0, 255),
      expiresAt: new Date(Date.now() + env.JWT_REFRESH_TTL_DAYS * 86_400_000),
    },
  });
  return { accessToken, refreshToken, sessionId: session.id };
}

export async function register(
  input: { username: string; email: string; password: string; displayName?: string; captchaToken?: string },
  meta: ClientMeta,
) {
  await verifyCaptcha(input.captchaToken, meta.ip);
  const email = input.email.toLowerCase();
  const usernameLower = input.username.toLowerCase();
  const existing = await prisma.user.findFirst({
    where: { OR: [{ email }, { usernameLower }] },
    select: { email: true },
  });
  if (existing) throw conflict(existing.email === email ? 'Bu e-posta zaten kayıtlı' : 'Bu kullanıcı adı alınmış');

  const user = await prisma.user.create({
    data: {
      username: input.username,
      usernameLower,
      email,
      displayName: input.displayName || input.username,
      passwordHash: await bcrypt.hash(input.password, BCRYPT_ROUNDS),
    },
  });
  await sendVerificationCode(user.id, 'EMAIL');
  const tokens = await issueTokens(user, meta);
  return { user, ...tokens };
}

export async function login(input: { login: string; password: string; captchaToken?: string }, meta: ClientMeta) {
  const key = input.login.toLowerCase();
  const user = await prisma.user.findFirst({ where: { OR: [{ email: key }, { usernameLower: key }] } });

  if (user?.lockedUntil && user.lockedUntil > new Date()) {
    throw tooMany(`Hesap geçici olarak kilitlendi. ${LOCK_MINUTES} dakika sonra tekrar deneyin.`);
  }
  if (user && user.failedLogins >= CAPTCHA_AFTER_FAILS && captchaEnabled()) {
    if (!input.captchaToken) throw captchaRequired();
    await verifyCaptcha(input.captchaToken, meta.ip);
  }

  const ok = await bcrypt.compare(input.password, user?.passwordHash ?? DUMMY_HASH);
  if (!user || !ok) {
    if (user) {
      const fails = user.failedLogins + 1;
      await prisma.user.update({
        where: { id: user.id },
        data: {
          failedLogins: fails,
          lockedUntil: fails >= MAX_FAILED_LOGINS ? new Date(Date.now() + LOCK_MINUTES * 60_000) : null,
        },
      });
    }
    throw unauthorized('Kullanıcı adı/e-posta veya şifre hatalı');
  }
  await assertNotBanned(user);
  await prisma.user.update({ where: { id: user.id }, data: { failedLogins: 0, lockedUntil: null, lastSeenAt: new Date() } });
  const tokens = await issueTokens(user, meta);
  return { user, ...tokens };
}

async function assertNotBanned(user: User) {
  if (user.status === 'ACTIVE') return;
  const ban = await prisma.ban.findFirst({
    where: { userId: user.id, liftedAt: null },
    orderBy: { createdAt: 'desc' },
  });
  // Süreli yasak dolduysa otomatik kaldır
  if (ban?.expiresAt && ban.expiresAt < new Date()) {
    await prisma.$transaction([
      prisma.ban.update({ where: { id: ban.id }, data: { liftedAt: new Date() } }),
      prisma.user.update({ where: { id: user.id }, data: { status: 'ACTIVE' } }),
    ]);
    invalidateUserStatus(user.id);
    return;
  }
  const until = ban?.expiresAt ? ` (${ban.expiresAt.toLocaleDateString('tr-TR')} tarihine kadar)` : '';
  throw forbidden(`Hesabınız yasaklandı${until}. Sebep: ${ban?.reason ?? 'Kural ihlali'}`);
}

/**
 * Refresh token rotasyonu. Daha önce kullanılmış (iptal edilmiş) bir token tekrar gelirse
 * token çalınmış kabul edilir ve aynı ailedeki tüm oturumlar iptal edilir.
 */
export async function refresh(refreshToken: string, meta: ClientMeta) {
  const session = await prisma.session.findUnique({ where: { tokenHash: sha256(refreshToken) }, include: { user: true } });
  if (!session) throw unauthorized('Geçersiz oturum');
  if (session.revokedAt) {
    await prisma.session.updateMany({ where: { family: session.family, revokedAt: null }, data: { revokedAt: new Date() } });
    logger.warn({ userId: session.userId, family: session.family }, 'Refresh token yeniden kullanımı tespit edildi');
    throw unauthorized('Oturum güvenlik nedeniyle sonlandırıldı. Lütfen tekrar giriş yapın.');
  }
  if (session.expiresAt < new Date()) throw unauthorized('Oturumun süresi doldu');
  await assertNotBanned(session.user);

  const tokens = await issueTokens(session.user, meta, session.family);
  await prisma.session.update({ where: { id: session.id }, data: { revokedAt: new Date(), replacedBy: tokens.sessionId } });
  await prisma.user.update({ where: { id: session.userId }, data: { lastSeenAt: new Date() } });
  return { user: session.user, ...tokens };
}

export async function logout(refreshToken: string | undefined, userId?: string, all = false) {
  if (all && userId) {
    await prisma.session.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: new Date() } });
    return;
  }
  if (refreshToken) {
    await prisma.session.updateMany({ where: { tokenHash: sha256(refreshToken), revokedAt: null }, data: { revokedAt: new Date() } });
  }
}

// ───────────── Doğrulama kodları (e-posta / telefon / şifre sıfırlama) ─────────────

const CODE_TTL_MIN = 10;
const MAX_CODE_ATTEMPTS = 5;

/**
 * Kod üretir ve "gönderir". SMTP/SMS sağlayıcısı (ör. SendGrid, Netgsm, Twilio) bu fonksiyonda
 * takılır; geliştirme ortamında kod loglanır.
 */
export async function sendVerificationCode(userId: string, type: VerificationType, target?: string) {
  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
  const to = target ?? (type === 'PHONE' ? user.phone : user.email);
  if (!to) throw badRequest('Doğrulanacak iletişim bilgisi yok');
  const code = randomCode(6);
  await prisma.verificationCode.updateMany({ where: { userId, type, consumedAt: null }, data: { consumedAt: new Date() } });
  await prisma.verificationCode.create({
    data: { userId, type, target: to, codeHash: sha256(`${userId}:${code}`), expiresAt: new Date(Date.now() + CODE_TTL_MIN * 60_000) },
  });
  if (env.LOG_VERIFICATION_CODES && !env.isProd) logger.info({ type, to, code }, '📨 Doğrulama kodu (dev)');
  return { sentTo: maskTarget(to), expiresInMinutes: CODE_TTL_MIN, ...(env.isTest ? { code } : {}) };
}

function maskTarget(t: string) {
  if (t.includes('@')) {
    const [name, domain] = t.split('@');
    return `${name!.slice(0, 2)}***@${domain}`;
  }
  return `${t.slice(0, 4)}*****${t.slice(-2)}`;
}

async function consumeCode(userId: string, type: VerificationType, code: string) {
  const vc = await prisma.verificationCode.findFirst({
    where: { userId, type, consumedAt: null },
    orderBy: { createdAt: 'desc' },
  });
  if (!vc || vc.expiresAt < new Date()) throw badRequest('Kodun süresi dolmuş. Yeni kod isteyin.');
  if (vc.attempts >= MAX_CODE_ATTEMPTS) throw tooMany('Çok fazla hatalı deneme. Yeni kod isteyin.');
  if (vc.codeHash !== sha256(`${userId}:${code}`)) {
    await prisma.verificationCode.update({ where: { id: vc.id }, data: { attempts: { increment: 1 } } });
    throw badRequest('Kod hatalı');
  }
  await prisma.verificationCode.update({ where: { id: vc.id }, data: { consumedAt: new Date() } });
  return vc;
}

export async function verifyEmail(userId: string, code: string) {
  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
  if (user.emailVerifiedAt) return;
  await consumeCode(userId, 'EMAIL', code);
  await prisma.user.update({ where: { id: userId }, data: { emailVerifiedAt: new Date() } });
  await addXp(userId, XP.EMAIL_VERIFIED);
}

export async function requestPhoneVerification(userId: string, phone: string) {
  const taken = await prisma.user.findFirst({ where: { phone, NOT: { id: userId } }, select: { id: true } });
  if (taken) throw conflict('Bu telefon numarası başka bir hesapta kayıtlı');
  return sendVerificationCode(userId, 'PHONE', phone);
}

export async function verifyPhone(userId: string, code: string) {
  const vc = await consumeCode(userId, 'PHONE', code);
  await prisma.user.update({ where: { id: userId }, data: { phone: vc.target, phoneVerifiedAt: new Date() } });
  await addXp(userId, XP.PHONE_VERIFIED);
}

export async function forgotPassword(email: string) {
  const user = await prisma.user.findUnique({ where: { email: email.toLowerCase() } });
  // Hesap var/yok bilgisini sızdırmamak için her zaman aynı yanıt
  if (!user) return { sent: true };
  const r = await sendVerificationCode(user.id, 'PASSWORD_RESET');
  return { sent: true, ...(env.isTest ? { code: r.code } : {}) };
}

export async function resetPassword(email: string, code: string, newPassword: string) {
  const user = await prisma.user.findUnique({ where: { email: email.toLowerCase() } });
  if (!user) throw badRequest('Kod hatalı');
  await consumeCode(user.id, 'PASSWORD_RESET', code);
  await prisma.user.update({
    where: { id: user.id },
    data: { passwordHash: await bcrypt.hash(newPassword, BCRYPT_ROUNDS), failedLogins: 0, lockedUntil: null },
  });
  await logout(undefined, user.id, true);
}

export async function changePassword(userId: string, current: string, next: string) {
  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
  if (!(await bcrypt.compare(current, user.passwordHash))) throw badRequest('Mevcut şifre hatalı');
  await prisma.user.update({ where: { id: userId }, data: { passwordHash: await bcrypt.hash(next, BCRYPT_ROUNDS) } });
  await logout(undefined, userId, true);
  await recomputeUser(userId);
}

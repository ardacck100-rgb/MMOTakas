import { env } from '../../config/env.js';
import { logger } from '../../lib/logger.js';
import { prisma } from '../../lib/prisma.js';

/**
 * Push bildirimleri Expo Push servisi üzerinden (Android'de FCM'e köprü) gönderilir.
 * Farklı bir sağlayıcı (doğrudan FCM, OneSignal) aynı imzayla takılabilir.
 */
export async function sendPush(userId: string, title: string, body: string, data: Record<string, unknown> = {}) {
  if (!env.PUSH_ENABLED) return;
  const tokens = await prisma.deviceToken.findMany({ where: { userId }, select: { token: true } });
  if (!tokens.length) return;
  const messages = tokens.map((t) => ({ to: t.token, title, body, data, sound: 'default', channelId: 'default' }));
  try {
    const res = await fetch('https://exp.host/--/api/v2/push/send', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        ...(env.EXPO_ACCESS_TOKEN ? { Authorization: `Bearer ${env.EXPO_ACCESS_TOKEN}` } : {}),
      },
      body: JSON.stringify(messages),
    });
    const json = (await res.json()) as { data?: { status: string; details?: { error?: string } }[] };
    // Geçersiz token'ları temizle
    const dead = (json.data ?? [])
      .map((r, i) => (r.details?.error === 'DeviceNotRegistered' ? tokens[i]?.token : null))
      .filter((t): t is string => !!t);
    if (dead.length) await prisma.deviceToken.deleteMany({ where: { token: { in: dead } } });
  } catch (err) {
    logger.warn({ err }, 'Push gönderilemedi');
  }
}

import type { NotificationType, Prisma } from '@prisma/client';
import { prisma } from '../../lib/prisma.js';
import { emitToUser } from '../../realtime/bus.js';
import { logger } from '../../lib/logger.js';
import { sendPush } from './push.js';

export interface NotifyInput {
  userId: string;
  type: NotificationType;
  title: string;
  body: string;
  data?: Record<string, unknown>;
  push?: boolean;
}

/** Uygulama içi bildirim oluşturur, socket ile anlık iletir ve (opsiyonel) push gönderir. Hata fırlatmaz. */
export async function notify(input: NotifyInput) {
  try {
    const n = await prisma.notification.create({
      data: {
        userId: input.userId,
        type: input.type,
        title: input.title.slice(0, 120),
        body: input.body.slice(0, 500),
        data: (input.data ?? {}) as Prisma.InputJsonValue,
      },
    });
    emitToUser(input.userId, 'notification:new', n);
    if (input.push !== false) void sendPush(input.userId, n.title, n.body, { ...input.data, notificationId: n.id, type: n.type });
    return n;
  } catch (err) {
    logger.error({ err }, 'Bildirim oluşturulamadı');
    return null;
  }
}

export async function notifyMany(userIds: string[], base: Omit<NotifyInput, 'userId'>) {
  await Promise.all([...new Set(userIds)].map((userId) => notify({ ...base, userId })));
}

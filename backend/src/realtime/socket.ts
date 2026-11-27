import type { Server as HttpServer } from 'node:http';
import { Server } from 'socket.io';
import { createAdapter } from '@socket.io/redis-adapter';
import { z } from 'zod';
import { env } from '../config/env.js';
import { verifyAccessToken } from '../lib/jwt.js';
import { prisma } from '../lib/prisma.js';
import { redis } from '../lib/redis.js';
import { logger } from '../lib/logger.js';
import { assertAccess } from '../modules/chat/chat.service.js';
import { convRoom, markOnline, setIO, userRoom } from './bus.js';

/**
 * Gerçek zamanlı katman.
 * Olaylar (sunucu → istemci): message:new, message:read, message:deleted, typing, conversation:update,
 *   notification:new, offer:update, trade:update, presence, session:revoked
 * Olaylar (istemci → sunucu): conversation:join, conversation:leave, typing
 */
export function createSocketServer(http: HttpServer) {
  const io = new Server(http, {
    cors: { origin: env.corsOrigins, credentials: true },
    maxHttpBufferSize: 64 * 1024, // dosyalar REST ile yüklenir; socket sadece küçük olaylar taşır
    pingInterval: 25_000,
    pingTimeout: 20_000,
  });

  if (redis) {
    const sub = redis.duplicate();
    io.adapter(createAdapter(redis, sub));
    logger.info('Socket.IO Redis adapter aktif (yatay ölçekleme)');
  }

  io.use((socket, next) => {
    const token = (socket.handshake.auth?.token as string | undefined) ?? socket.handshake.headers.authorization?.replace('Bearer ', '');
    if (!token) return next(new Error('UNAUTHORIZED'));
    try {
      const p = verifyAccessToken(token);
      socket.data.userId = p.sub;
      next();
    } catch {
      next(new Error('UNAUTHORIZED'));
    }
  });

  // Socket başına basit olay hız sınırı (flood koruması)
  const FLOOD_WINDOW_MS = 10_000;
  const FLOOD_MAX = 60;

  io.on('connection', (socket) => {
    const userId: string = socket.data.userId;
    socket.join(userRoom(userId));
    const cameOnline = markOnline(userId, 1);
    if (cameOnline) socket.broadcast.emit('presence', { userId, online: true });

    let windowStart = Date.now();
    let count = 0;
    socket.use((_packet, next) => {
      const now = Date.now();
      if (now - windowStart > FLOOD_WINDOW_MS) {
        windowStart = now;
        count = 0;
      }
      if (++count > FLOOD_MAX) return next(new Error('RATE_LIMITED'));
      next();
    });

    const convSchema = z.object({ conversationId: z.string().min(1).max(40) });

    socket.on('conversation:join', async (payload, ack?: (r: unknown) => void) => {
      const parsed = convSchema.safeParse(payload);
      if (!parsed.success) return ack?.({ ok: false });
      try {
        await assertAccess(parsed.data.conversationId, userId);
        socket.join(convRoom(parsed.data.conversationId));
        ack?.({ ok: true });
      } catch {
        ack?.({ ok: false, error: 'FORBIDDEN' });
      }
    });

    socket.on('conversation:leave', (payload) => {
      const parsed = convSchema.safeParse(payload);
      if (parsed.success) socket.leave(convRoom(parsed.data.conversationId));
    });

    socket.on('typing', (payload) => {
      const parsed = convSchema.extend({ isTyping: z.boolean() }).safeParse(payload);
      if (!parsed.success) return;
      const room = convRoom(parsed.data.conversationId);
      if (!socket.rooms.has(room)) return;
      socket.to(room).emit('typing', { conversationId: parsed.data.conversationId, userId, isTyping: parsed.data.isTyping });
    });

    socket.on('error', (err) => logger.debug({ err, userId }, 'socket error'));

    socket.on('disconnect', () => {
      const stillOnline = markOnline(userId, -1);
      if (!stillOnline) {
        socket.broadcast.emit('presence', { userId, online: false });
        void prisma.user.update({ where: { id: userId }, data: { lastSeenAt: new Date() } }).catch(() => undefined);
      }
    });
  });

  setIO(io);
  return io;
}

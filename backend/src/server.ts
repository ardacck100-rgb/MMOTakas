import { createServer } from 'node:http';
import { createApp } from './app.js';
import { env } from './config/env.js';
import { logger } from './lib/logger.js';
import { prisma } from './lib/prisma.js';
import { redis } from './lib/redis.js';
import { createSocketServer } from './realtime/socket.js';
import { startScheduler } from './jobs/scheduler.js';

const app = createApp();
const http = createServer(app);
const io = createSocketServer(http);
const stopScheduler = startScheduler();

http.listen(env.PORT, () => logger.info(`🚀 MMOTakas API http://localhost:${env.PORT} (${env.NODE_ENV})`));

async function shutdown(signal: string) {
  logger.info(`${signal} alındı, kapatılıyor…`);
  stopScheduler();
  io.close();
  http.close();
  await prisma.$disconnect();
  redis?.disconnect();
  process.exit(0);
}
process.on('SIGTERM', () => void shutdown('SIGTERM'));
process.on('SIGINT', () => void shutdown('SIGINT'));

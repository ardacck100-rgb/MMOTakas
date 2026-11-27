import { Redis } from 'ioredis';
import { env } from '../config/env.js';
import { logger } from './logger.js';

/** REDIS_URL tanımlıysa paylaşılan bağlantı, değilse null (tek instance modunda bellek içi yedekler devreye girer). */
export const redis: Redis | null = env.REDIS_URL
  ? new Redis(env.REDIS_URL, { maxRetriesPerRequest: 3, lazyConnect: false })
  : null;

redis?.on('error', (err) => logger.error({ err }, 'Redis bağlantı hatası'));

import rateLimit, { type Options } from 'express-rate-limit';
import { RedisStore, type RedisReply } from 'rate-limit-redis';
import type { Request } from 'express';
import { redis } from '../lib/redis.js';
import { env } from '../config/env.js';

function store(prefix: string): Options['store'] | undefined {
  if (!redis) return undefined; // bellek içi
  const client = redis;
  return new RedisStore({
    prefix: `rl:${prefix}:`,
    sendCommand: (command: string, ...args: string[]) =>
      client.call(command, ...args) as Promise<RedisReply>,
  });
}

/** Giriş yapmış kullanıcıda kullanıcı id'si, değilse IP bazlı anahtar */
const keyGenerator = (req: Request) => (req.user ? `u:${req.user.id}` : `ip:${req.ip}`);

const make = (prefix: string, windowMs: number, limit: number, message: string) =>
  rateLimit({
    windowMs,
    limit: env.isTest ? 10_000 : limit,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    keyGenerator,
    store: store(prefix),
    handler: (_req, res) => {
      res.status(429).json({ error: { code: 'TOO_MANY_REQUESTS', message } });
    },
  });

export const globalLimiter = make('global', 60_000, 300, 'Çok fazla istek gönderdiniz. Lütfen biraz bekleyin.');
export const authLimiter = make('auth', 15 * 60_000, 20, 'Çok fazla giriş denemesi. 15 dakika sonra tekrar deneyin.');
export const codeLimiter = make('code', 60 * 60_000, 6, 'Çok fazla doğrulama kodu istendi. Daha sonra tekrar deneyin.');
export const writeLimiter = make('write', 60_000, 30, 'Çok hızlı işlem yapıyorsunuz.');
export const messageLimiter = make('msg', 60_000, 40, 'Çok hızlı mesaj gönderiyorsunuz.');
export const uploadLimiter = make('upload', 10 * 60_000, 60, 'Çok fazla dosya yüklediniz.');
export const listingCreateLimiter = make('listing', 60 * 60_000, 20, 'Saatlik ilan oluşturma sınırına ulaştınız.');

import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import compression from 'compression';
import cookieParser from 'cookie-parser';
import path from 'node:path';
import { pinoHttp } from 'pino-http';
import { env } from './config/env.js';
import { logger } from './lib/logger.js';
import { prisma } from './lib/prisma.js';
import { globalLimiter } from './middleware/rateLimit.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { authRouter } from './modules/auth/auth.routes.js';
import { userRouter } from './modules/users/user.routes.js';
import { gameRouter } from './modules/games/game.routes.js';
import { listingRouter } from './modules/listings/listing.routes.js';
import { offerRouter } from './modules/offers/offer.routes.js';
import { tradeRouter } from './modules/trades/trade.routes.js';
import { chatRouter } from './modules/chat/chat.routes.js';
import { favoriteRouter } from './modules/social/favorite.routes.js';
import { notificationRouter } from './modules/notifications/notification.routes.js';
import { reportRouter } from './modules/reports/report.routes.js';
import { homeRouter } from './modules/home/home.routes.js';
import { uploadRouter } from './modules/uploads/upload.routes.js';
import { adminRouter } from './modules/admin/admin.routes.js';

export function createApp() {
  const app = express();
  app.set('trust proxy', env.TRUST_PROXY);
  app.disable('x-powered-by');

  app.use(
    helmet({
      contentSecurityPolicy: {
        useDefaults: true,
        directives: { defaultSrc: ["'none'"], imgSrc: ["'self'", 'data:'], mediaSrc: ["'self'"], frameAncestors: ["'none'"] },
      },
      crossOriginResourcePolicy: { policy: 'cross-origin' }, // görseller mobil/admin istemcilerden yüklenebilsin
    }),
  );
  app.use(
    cors({
      origin: (origin, cb) => {
        // Mobil uygulamalar Origin göndermez; tarayıcıdan gelenler beyaz listeye tabi
        if (!origin || env.corsOrigins.includes(origin)) return cb(null, true);
        cb(new Error('CORS engellendi'));
      },
      credentials: true,
      allowedHeaders: ['Content-Type', 'Authorization', 'X-CSRF-Token', 'X-Client'],
    }),
  );
  app.use(compression());
  app.use(express.json({ limit: '200kb' }));
  app.use(express.urlencoded({ extended: false, limit: '50kb' }));
  app.use(cookieParser());
  if (!env.isTest) app.use(pinoHttp({ logger, autoLogging: { ignore: (req) => req.url === '/health' } }));

  // Yüklenen dosyalar: içerik tipi koklama kapalı, script çalıştırılamaz, uzun önbellek
  app.use(
    '/uploads',
    express.static(path.resolve(env.UPLOAD_DIR), {
      maxAge: '30d',
      immutable: true,
      index: false,
      dotfiles: 'deny',
      setHeaders: (res, filePath) => {
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
        if (!/\.(webp|png|jpe?g|gif|mp4|webm|mov)$/i.test(filePath)) res.setHeader('Content-Disposition', 'attachment');
      },
    }),
  );

  app.get('/health', async (_req, res) => {
    await prisma.$queryRaw`SELECT 1`;
    res.json({ status: 'ok', time: new Date().toISOString() });
  });

  const api = express.Router();
  api.use(globalLimiter);
  api.use('/auth', authRouter);
  api.use('/home', homeRouter);
  api.use('/users', userRouter);
  api.use('/games', gameRouter);
  api.use('/listings', listingRouter);
  api.use('/offers', offerRouter);
  api.use('/trades', tradeRouter);
  api.use('/conversations', chatRouter);
  api.use('/favorites', favoriteRouter);
  api.use('/notifications', notificationRouter);
  api.use('/reports', reportRouter);
  api.use('/uploads', uploadRouter);
  api.use('/admin', adminRouter);
  app.use('/api/v1', api);

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}

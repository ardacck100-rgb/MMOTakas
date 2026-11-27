import { Prisma, PrismaClient } from '@prisma/client';
import { env } from '../config/env.js';

// Decimal alanları JSON'da sayı olarak dönsün (fiyatlar 14,2 hassasiyette, double için güvenli).
(Prisma.Decimal.prototype as unknown as { toJSON: () => number }).toJSON = function (this: Prisma.Decimal) {
  return this.toNumber();
};

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: env.isProd ? ['error'] : ['error', 'warn'],
  });

if (!env.isProd) globalForPrisma.prisma = prisma;

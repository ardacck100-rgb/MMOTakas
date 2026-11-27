import type { Prisma } from '@prisma/client';
import type { Request } from 'express';
import { prisma } from '../../lib/prisma.js';

export async function audit(req: Request, action: string, targetType?: string, targetId?: string, meta?: Record<string, unknown>) {
  await prisma.auditLog.create({
    data: { actorId: req.user?.id, action, targetType, targetId, meta: meta as Prisma.InputJsonValue, ip: req.ip },
  });
}

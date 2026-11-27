import type { Role } from '@prisma/client';

declare global {
  namespace Express {
    interface Request {
      user?: { id: string; role: Role; username: string };
      valid?: { body?: any; query?: any; params?: any };
    }
  }
}

export {};

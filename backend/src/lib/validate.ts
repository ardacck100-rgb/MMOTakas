import type { NextFunction, Request, Response } from 'express';
import { z, type ZodTypeAny } from 'zod';
import { badRequest } from './errors.js';
import { cleanText } from './sanitize.js';

type Part = 'body' | 'query' | 'params';

/** Zod ile doğrulama; doğrulanmış veri req.valid[part] altına yazılır. */
export const validate =
  (schemas: Partial<Record<Part, ZodTypeAny>>) => (req: Request, _res: Response, next: NextFunction) => {
    req.valid ??= {};
    for (const part of Object.keys(schemas) as Part[]) {
      const result = schemas[part]!.safeParse(req[part]);
      if (!result.success) {
        return next(badRequest('Doğrulama hatası', result.error.flatten()));
      }
      req.valid[part] = result.data;
    }
    next();
  };

/** Kısa, tek satırlık, HTML'den arındırılmış metin */
export const zText = (min: number, max: number) =>
  z
    .string()
    .transform((s) => cleanText(s))
    .pipe(z.string().min(min).max(max));

/** Çok satırlı, HTML'den arındırılmış metin */
export const zLongText = (min: number, max: number) =>
  z
    .string()
    .transform((s) => cleanText(s, { multiline: true }))
    .pipe(z.string().min(min).max(max));

export const zId = z.string().min(1).max(40).regex(/^[a-z0-9]+$/i, 'Geçersiz kimlik');

export const zPage = z.object({
  cursor: z.string().max(40).optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

/** Cursor tabanlı sayfalama yardımcısı: limit+1 kayıt çekilir, fazlası varsa nextCursor döner. */
export function paginate<T extends { id: string }>(rows: T[], limit: number) {
  const hasMore = rows.length > limit;
  const items = hasMore ? rows.slice(0, limit) : rows;
  return { items, nextCursor: hasMore ? items[items.length - 1]!.id : null };
}

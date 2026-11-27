import { z } from 'zod';
import { badRequest } from '../../lib/errors.js';
import { cleanText } from '../../lib/sanitize.js';

/**
 * Kategoriye özel dinamik ilan alanları. Admin panelinden tanımlanır, kod değişikliği gerekmez.
 * Ör: Hesap kategorisi için "Karakter Sınıfı (select)", "Seviye (number)", "Mail değişebilir mi (boolean)".
 */
export const fieldDefSchema = z.object({
  key: z.string().regex(/^[a-z][a-zA-Z0-9_]{0,31}$/, 'Alan anahtarı küçük harfle başlamalı (a-z, 0-9, _)'),
  label: z.string().trim().min(1).max(40),
  type: z.enum(['text', 'number', 'select', 'boolean']),
  options: z.array(z.string().trim().min(1).max(40)).max(50).optional(),
  required: z.boolean().default(false),
  min: z.number().optional(),
  max: z.number().optional(),
  unit: z.string().max(12).optional(),
  filterable: z.boolean().default(false),
});

export const fieldDefsSchema = z
  .array(fieldDefSchema)
  .max(20)
  .superRefine((defs, ctx) => {
    const keys = new Set<string>();
    defs.forEach((d, i) => {
      if (keys.has(d.key)) ctx.addIssue({ code: 'custom', path: [i, 'key'], message: 'Alan anahtarları benzersiz olmalı' });
      keys.add(d.key);
      if (d.type === 'select' && !d.options?.length)
        ctx.addIssue({ code: 'custom', path: [i, 'options'], message: 'Seçim alanı için seçenek gerekli' });
    });
  });

export type FieldDef = z.infer<typeof fieldDefSchema>;

/** İlan attributes nesnesini kategori tanımına göre doğrular ve temizler. Tanımsız anahtarlar atılır. */
export function validateAttributes(defsRaw: unknown, input: Record<string, unknown> | undefined) {
  const defs = fieldDefsSchema.safeParse(defsRaw);
  if (!defs.success) return {};
  const out: Record<string, string | number | boolean> = {};
  const errors: Record<string, string> = {};
  for (const d of defs.data) {
    const v = input?.[d.key];
    if (v === undefined || v === null || v === '') {
      if (d.required) errors[d.key] = `${d.label} zorunlu`;
      continue;
    }
    switch (d.type) {
      case 'number': {
        const n = typeof v === 'number' ? v : Number(v);
        if (!Number.isFinite(n)) errors[d.key] = `${d.label} sayı olmalı`;
        else if (d.min !== undefined && n < d.min) errors[d.key] = `${d.label} en az ${d.min} olmalı`;
        else if (d.max !== undefined && n > d.max) errors[d.key] = `${d.label} en fazla ${d.max} olmalı`;
        else out[d.key] = n;
        break;
      }
      case 'boolean':
        out[d.key] = v === true || v === 'true';
        break;
      case 'select':
        if (typeof v !== 'string' || !d.options?.includes(v)) errors[d.key] = `${d.label} için geçersiz seçim`;
        else out[d.key] = v;
        break;
      default: {
        const s = cleanText(String(v)).slice(0, 120);
        if (s) out[d.key] = s;
      }
    }
  }
  if (Object.keys(errors).length) throw badRequest('İlan alanları hatalı', { fieldErrors: errors });
  return out;
}

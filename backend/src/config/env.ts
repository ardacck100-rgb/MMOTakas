import 'dotenv/config';
import { z } from 'zod';

const bool = z
  .union([z.boolean(), z.string()])
  .transform((v) => (typeof v === 'boolean' ? v : ['1', 'true', 'yes', 'on'].includes(v.toLowerCase())));

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().default(4000),
  CORS_ORIGINS: z.string().default('http://localhost:5173'),
  PUBLIC_URL: z.string().url().default('http://localhost:4000'),
  TRUST_PROXY: z.coerce.number().int().default(1),

  DATABASE_URL: z.string().min(1),
  REDIS_URL: z.string().optional().default(''),

  JWT_ACCESS_SECRET: z.string().min(32),
  JWT_REFRESH_SECRET: z.string().min(32),
  JWT_ACCESS_TTL: z.string().default('15m'),
  JWT_REFRESH_TTL_DAYS: z.coerce.number().int().positive().default(30),

  CAPTCHA_PROVIDER: z.enum(['none', 'turnstile', 'hcaptcha']).default('none'),
  CAPTCHA_SECRET: z.string().optional().default(''),
  CAPTCHA_SITE_KEY: z.string().optional().default(''),

  UPLOAD_DIR: z.string().default('./uploads'),
  MAX_IMAGE_MB: z.coerce.number().positive().default(8),
  MAX_VIDEO_MB: z.coerce.number().positive().default(50),
  MAX_FILE_MB: z.coerce.number().positive().default(10),

  EXPO_ACCESS_TOKEN: z.string().optional().default(''),
  PUSH_ENABLED: bool.default(false),
  LOG_VERIFICATION_CODES: bool.default(false),

  LISTING_TTL_DAYS: z.coerce.number().int().positive().default(30),
  OFFER_DEFAULT_HOURS: z.coerce.number().int().positive().default(48),
});

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  // eslint-disable-next-line no-console
  console.error('❌ Geçersiz ortam değişkenleri:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}

const e = parsed.data;

if (e.NODE_ENV === 'production') {
  const weak = [e.JWT_ACCESS_SECRET, e.JWT_REFRESH_SECRET].some((s) => s.startsWith('change-me') || s.length < 64);
  if (weak) {
    // eslint-disable-next-line no-console
    console.error('❌ Üretimde JWT gizli anahtarları en az 64 karakter ve rastgele olmalıdır.');
    process.exit(1);
  }
}

export const env = {
  ...e,
  isProd: e.NODE_ENV === 'production',
  isTest: e.NODE_ENV === 'test',
  corsOrigins: e.CORS_ORIGINS.split(',').map((s) => s.trim()).filter(Boolean),
};

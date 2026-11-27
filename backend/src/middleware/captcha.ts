import { env } from '../config/env.js';
import { captchaRequired } from '../lib/errors.js';
import { logger } from '../lib/logger.js';

const VERIFY_URL = {
  turnstile: 'https://challenges.cloudflare.com/turnstile/v0/siteverify',
  hcaptcha: 'https://api.hcaptcha.com/siteverify',
} as const;

export const captchaEnabled = () => env.CAPTCHA_PROVIDER !== 'none' && !!env.CAPTCHA_SECRET;

/** CAPTCHA token'ını sağlayıcıda doğrular. CAPTCHA kapalıysa her zaman geçer. */
export async function verifyCaptcha(token: string | undefined, ip?: string): Promise<void> {
  if (!captchaEnabled()) return;
  if (!token) throw captchaRequired();
  const provider = env.CAPTCHA_PROVIDER as 'turnstile' | 'hcaptcha';
  try {
    const body = new URLSearchParams({ secret: env.CAPTCHA_SECRET, response: token });
    if (ip) body.set('remoteip', ip);
    const res = await fetch(VERIFY_URL[provider], { method: 'POST', body });
    const json = (await res.json()) as { success?: boolean };
    if (!json.success) throw captchaRequired();
  } catch (err) {
    logger.warn({ err }, 'CAPTCHA doğrulaması başarısız');
    throw captchaRequired();
  }
}

import { redis } from './redis.js';
import { sha256 } from './crypto.js';
import { badRequest, tooMany } from './errors.js';

/**
 * Basit ama etkili anti-spam katmanı:
 *  - Aynı içeriğin kısa sürede tekrar tekrar gönderilmesini engeller
 *  - Yeni / düşük güvenli hesapların link paylaşımını sınırlar
 *  - Yasaklı kelime / dolandırıcılık kalıplarını reddeder
 */
const BLOCKED_PATTERNS: RegExp[] = [
  /discord\.gg\/[a-z0-9]+/i, // platform dışı yönlendirme (dolandırıcılığın klasik yolu)
  /(whats?app|telegram)\s*[:\-]?\s*\+?\d{6,}/i,
  /\b(free|bedava)\s+(gold|yang|coin|gb)\b.*(tıkla|click)/i,
  /\b(şifreni|sifreni|password)\s+(ver|gönder|send)\b/i,
];

const URL_RE = /https?:\/\/|www\./gi;

const memory = new Map<string, number>();

async function seen(key: string, ttlSec: number): Promise<number> {
  if (redis) {
    const n = await redis.incr(key);
    if (n === 1) await redis.expire(key, ttlSec);
    return n;
  }
  const now = Date.now();
  const exp = memory.get(`${key}:exp`);
  if (!exp || exp < now) {
    memory.set(key, 0);
    memory.set(`${key}:exp`, now + ttlSec * 1000);
  }
  const n = (memory.get(key) ?? 0) + 1;
  memory.set(key, n);
  if (memory.size > 100_000) memory.clear();
  return n;
}

export async function assertNotSpam(userId: string, text: string, trustScore: number) {
  const t = text.trim();
  if (!t) return;

  for (const re of BLOCKED_PATTERNS) {
    if (re.test(t)) throw badRequest('Mesajınız güvenlik filtresine takıldı. Platform dışı iletişim bilgisi paylaşmayın.');
  }

  const links = t.match(URL_RE)?.length ?? 0;
  if (links > 0 && trustScore < 30) throw badRequest('Link paylaşabilmek için güven puanınızın en az 30 olması gerekir.');
  if (links > 3) throw badRequest('Bir mesajda en fazla 3 link paylaşabilirsiniz.');

  const dup = await seen(`spam:dup:${userId}:${sha256(t.toLowerCase()).slice(0, 16)}`, 120);
  if (dup > 3) throw tooMany('Aynı mesajı tekrar tekrar gönderemezsiniz.');

  if (/(.)\1{14,}/.test(t)) throw badRequest('Mesaj spam olarak algılandı.');
}

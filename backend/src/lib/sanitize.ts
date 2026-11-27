import sanitizeHtml from 'sanitize-html';

/**
 * XSS koruması: kullanıcı metinlerinde HTML'e izin verilmez.
 * Tüm etiketler atılır, kontrol karakterleri temizlenir, boşluklar normalize edilir.
 */
export function cleanText(input: string, opts: { multiline?: boolean } = {}): string {
  const stripped = sanitizeHtml(input, { allowedTags: [], allowedAttributes: {}, disallowedTagsMode: 'discard' })
    // sanitize-html entity'leri encode eder; düz metin olarak saklamak için geri çeviriyoruz.
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '');
  const normalized = opts.multiline
    ? stripped.replace(/\r\n/g, '\n').replace(/\n{4,}/g, '\n\n\n')
    : stripped.replace(/\s+/g, ' ');
  // Kalan "<" karakterleri düz metindir; istemciler metni her zaman text olarak render eder.
  return normalized.trim();
}

export const slugify = (s: string) =>
  s
    .toLocaleLowerCase('tr')
    .replace(/ğ/g, 'g')
    .replace(/ü/g, 'u')
    .replace(/ş/g, 's')
    .replace(/ı/g, 'i')
    .replace(/ö/g, 'o')
    .replace(/ç/g, 'c')
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);

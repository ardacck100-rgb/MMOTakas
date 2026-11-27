import { describe, expect, it } from 'vitest';
import { computeTrustScore, levelForXp, xpForLevel } from '../src/modules/trust/trust.service.js';
import { validateAttributes } from '../src/modules/games/attributes.js';
import { cleanText } from '../src/lib/sanitize.js';

describe('güven puanı', () => {
  const base = { emailVerified: false, phoneVerified: false, isVerified: false, ratingAvg: 0, ratingCount: 0, completedTrades: 0, accountAgeDays: 0, scamReports: 0 };

  it('yeni hesap düşük puanla başlar', () => {
    expect(computeTrustScore(base)).toBe(10);
  });

  it('doğrulamalar ve işlemler puanı artırır, 100 ile sınırlıdır', () => {
    const s = computeTrustScore({ ...base, emailVerified: true, phoneVerified: true, isVerified: true, ratingAvg: 5, ratingCount: 50, completedTrades: 200, accountAgeDays: 1000 });
    expect(s).toBe(100);
  });

  it('onaylı dolandırıcılık bildirimi puanı sert düşürür, 0 altına inmez', () => {
    expect(computeTrustScore({ ...base, emailVerified: true, scamReports: 1 })).toBe(0);
  });
});

describe('seviye eğrisi', () => {
  it('xp → seviye tutarlı', () => {
    expect(levelForXp(0)).toBe(1);
    expect(levelForXp(50)).toBe(2);
    expect(levelForXp(xpForLevel(10))).toBe(10);
  });
});

describe('dinamik kategori alanları', () => {
  const defs = [
    { key: 'charLevel', label: 'Seviye', type: 'number', min: 1, max: 99, required: true },
    { key: 'server', label: 'Bölge', type: 'select', options: ['EU', 'NA'] },
    { key: 'note', label: 'Not', type: 'text' },
  ];
  it('geçerli değerleri temizleyip döndürür, tanımsız anahtarları atar', () => {
    expect(validateAttributes(defs, { charLevel: '50', server: 'EU', note: '<b>selam</b>', hack: 1 })).toEqual({ charLevel: 50, server: 'EU', note: 'selam' });
  });
  it('zorunlu ve aralık dışı alanları reddeder', () => {
    expect(() => validateAttributes(defs, { charLevel: 150 })).toThrow();
    expect(() => validateAttributes(defs, {})).toThrow();
    expect(() => validateAttributes(defs, { charLevel: 5, server: 'ASIA' })).toThrow();
  });
});

describe('XSS temizleme', () => {
  it('HTML etiketlerini ve scriptleri atar', () => {
    expect(cleanText('<script>alert(1)</script>Merhaba <img src=x onerror=alert(1)>dünya')).toBe('Merhaba dünya');
  });
});

import i18n from '@/i18n';

const locale = () => (i18n.language === 'en' ? 'en-US' : 'tr-TR');

export function money(value: number | null | undefined, currency = 'TRY') {
  if (value === null || value === undefined) return '—';
  return new Intl.NumberFormat(locale(), { style: 'currency', currency, maximumFractionDigits: value % 1 ? 2 : 0 }).format(value);
}

export function compact(n: number) {
  return new Intl.NumberFormat(locale(), { notation: 'compact', maximumFractionDigits: 1 }).format(n);
}

export function timeAgo(date: string | Date) {
  const d = typeof date === 'string' ? new Date(date) : date;
  const s = Math.max(1, Math.floor((Date.now() - d.getTime()) / 1000));
  const t = i18n.t.bind(i18n);
  if (s < 60) return t('time.now');
  if (s < 3600) return t('time.minutes', { count: Math.floor(s / 60) });
  if (s < 86400) return t('time.hours', { count: Math.floor(s / 3600) });
  if (s < 86400 * 30) return t('time.days', { count: Math.floor(s / 86400) });
  return d.toLocaleDateString(locale());
}

export function clockTime(date: string | Date) {
  return new Date(date).toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' });
}

export const trustColor = (score: number) => (score >= 70 ? '#00E676' : score >= 40 ? '#FFC400' : '#FF5370');

export const fileSize = (bytes?: number | null) =>
  !bytes ? '' : bytes > 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.ceil(bytes / 1024)} KB`;

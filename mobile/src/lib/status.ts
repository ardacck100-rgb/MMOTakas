import { colors } from '@/theme';

export const OFFER_COLORS: Record<string, string> = { PENDING: colors.warning, ACCEPTED: colors.success, REJECTED: colors.danger, CANCELLED: colors.textMuted, EXPIRED: colors.textMuted, COUNTERED: colors.accent };
export const TRADE_COLORS: Record<string, string> = { IN_PROGRESS: colors.warning, COMPLETED: colors.success, CANCELLED: colors.textMuted, DISPUTED: colors.danger };
export const LISTING_COLORS: Record<string, string> = { ACTIVE: colors.success, RESERVED: colors.warning, SOLD: colors.accent, EXPIRED: colors.textMuted, REMOVED: colors.danger, PENDING_REVIEW: colors.warning };

export type Role = 'USER' | 'MODERATOR' | 'ADMIN';
export type UserStatus = 'ACTIVE' | 'SUSPENDED' | 'BANNED';

export interface Page<T> {
  items: T[];
  nextCursor: string | null;
}

export interface MiniUser {
  id: string;
  username: string;
  displayName: string;
  avatarUrl?: string | null;
  level: number;
  trustScore: number;
  ratingAvg: number;
  ratingCount: number;
  isVerified: boolean;
}

export interface AdminUser extends MiniUser {
  email: string;
  phone?: string | null;
  role: Role;
  status: UserStatus;
  emailVerifiedAt?: string | null;
  phoneVerifiedAt?: string | null;
  completedTrades: number;
  scamReportCount: number;
  lastSeenAt?: string | null;
  createdAt: string;
  _count?: { listings: number; reportsAgainst: number };
}

export interface FieldDef {
  key: string;
  label: string;
  type: 'text' | 'number' | 'select' | 'boolean';
  options?: string[];
  required?: boolean;
  min?: number;
  max?: number;
  unit?: string;
  filterable?: boolean;
}

export interface Category {
  id: string;
  gameId: string | null;
  name: string;
  slug: string;
  kind: 'ITEM' | 'CURRENCY' | 'ACCOUNT' | 'SERVICE' | 'OTHER';
  icon?: string | null;
  fields: FieldDef[];
  hasUpgrade: boolean;
  isActive: boolean;
  sortOrder: number;
  _count?: { listings: number; items: number };
}

export interface Server {
  id: string;
  name: string;
  slug: string;
  region?: string | null;
  isActive: boolean;
  sortOrder: number;
  _count?: { listings: number };
}

export interface Game {
  id: string;
  slug: string;
  name: string;
  shortName?: string | null;
  description?: string | null;
  iconUrl?: string | null;
  coverUrl?: string | null;
  color: string;
  currencyName?: string | null;
  isActive: boolean;
  sortOrder: number;
  listingCount: number;
  followerCount: number;
  _count?: { servers: number; categories: number; items: number; listings: number };
  servers?: Server[];
  categories?: Category[];
  globalCategories?: Category[];
}

export interface Item {
  id: string;
  name: string;
  slug: string;
  rarity: string;
  maxUpgrade?: number | null;
  categoryId?: string | null;
  iconUrl?: string | null;
  isActive: boolean;
  category?: { name: string } | null;
  _count?: { listings: number };
}

export interface Listing {
  id: string;
  title: string;
  status: string;
  type: string;
  price: number | null;
  currency: string;
  isFeatured: boolean;
  createdAt: string;
  removedReason?: string | null;
  seller: MiniUser;
  game: { name: string; color: string };
  server?: { name: string } | null;
  media: { url: string; thumbUrl?: string }[];
  _count?: { reports: number };
}

export interface Report {
  id: string;
  type: string;
  status: string;
  reason: string;
  evidence: string[];
  resolution?: string | null;
  createdAt: string;
  reporter: MiniUser;
  targetUser?: (MiniUser & { status: UserStatus; scamReportCount: number }) | null;
  listing?: { id: string; title: string; status: string } | null;
  trade?: { id: string; status: string } | null;
  resolvedBy?: { username: string } | null;
}

export interface Badge {
  id: string;
  code: string;
  name: string;
  description: string;
  icon: string;
  color: string;
  isAuto: boolean;
  sortOrder: number;
  _count?: { users: number };
}

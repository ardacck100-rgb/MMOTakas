export type ListingType = 'SELL' | 'BUY' | 'TRADE';
export type ListingStatus = 'PENDING_REVIEW' | 'ACTIVE' | 'RESERVED' | 'SOLD' | 'EXPIRED' | 'REMOVED';
export type OfferStatus = 'PENDING' | 'ACCEPTED' | 'REJECTED' | 'CANCELLED' | 'EXPIRED' | 'COUNTERED';
export type TradeStatus = 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED' | 'DISPUTED';
export type Rarity = 'COMMON' | 'UNCOMMON' | 'RARE' | 'EPIC' | 'LEGENDARY' | 'MYTHIC';

export interface Page<T> {
  items: T[];
  nextCursor: string | null;
}

export interface BadgeT {
  code: string;
  name: string;
  icon: string;
  color: string;
  description: string;
  awardedAt?: string;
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
  isOnline?: boolean;
  completedTrades?: number;
}

export interface PublicUser extends MiniUser {
  role: 'USER' | 'MODERATOR' | 'ADMIN';
  completedTrades: number;
  lastSeenAt?: string | null;
  createdAt: string;
  emailVerified: boolean;
  phoneVerified: boolean;
  badges: BadgeT[];
  bio?: string | null;
  activeListings?: number;
  stats?: { activeListings: number; followers: number; following: number; ratingDistribution: Record<string, number> };
  isFollowing?: boolean;
}

export interface Me extends Omit<PublicUser, 'badges' | 'stats'> {
  email: string;
  phone?: string | null;
  xp: number;
  locale: string;
  status: string;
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
}

export interface Category {
  id: string;
  name: string;
  slug: string;
  kind: 'ITEM' | 'CURRENCY' | 'ACCOUNT' | 'SERVICE' | 'OTHER';
  icon?: string | null;
  fields: FieldDef[];
  hasUpgrade: boolean;
  gameId?: string | null;
}

export interface Server {
  id: string;
  name: string;
  slug: string;
  region?: string | null;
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
  followerCount: number;
  listingCount: number;
  isFollowing?: boolean;
  servers?: Server[];
  categories?: Category[];
}

export interface CatalogItem {
  id: string;
  name: string;
  iconUrl?: string | null;
  rarity: Rarity;
  categoryId?: string | null;
  maxUpgrade?: number | null;
}

export interface Media {
  id?: string;
  url: string;
  thumbUrl?: string | null;
  type: 'IMAGE' | 'VIDEO';
  width?: number | null;
  height?: number | null;
}

export interface Listing {
  id: string;
  sellerId: string;
  type: ListingType;
  status: ListingStatus;
  title: string;
  description: string;
  upgradeLevel?: number | null;
  quantity: number;
  price: number | null;
  currency: string;
  acceptsTrade: boolean;
  tradeWants?: string | null;
  attributes: Record<string, string | number | boolean>;
  viewCount: number;
  favoriteCount: number;
  isFeatured: boolean;
  bumpedAt: string;
  createdAt: string;
  expiresAt?: string | null;
  seller: MiniUser;
  game: Pick<Game, 'id' | 'slug' | 'name' | 'shortName' | 'iconUrl' | 'color' | 'currencyName'>;
  server?: Server | null;
  category?: Category | null;
  item?: Pick<CatalogItem, 'id' | 'name' | 'iconUrl' | 'rarity'> | null;
  media: Media[];
  isFavorited?: boolean;
  isOwner?: boolean;
}

export interface ListingDetail extends Omit<Listing, 'seller'> {
  seller: PublicUser;
  serverId?: string | null;
  categoryId?: string | null;
  itemId?: string | null;
  gameId: string;
}

export interface OfferItem {
  id: string;
  side: 'GIVE' | 'WANT';
  listingId?: string | null;
  description: string;
  quantity: number;
  amount?: number | null;
  listing?: { id: string; title: string; media: { thumbUrl?: string | null }[] } | null;
}

export interface Offer {
  id: string;
  listingId?: string | null;
  fromUserId: string;
  toUserId: string;
  fromUser: MiniUser;
  toUser: MiniUser;
  message?: string | null;
  status: OfferStatus;
  expiresAt: string;
  createdAt: string;
  parentOfferId?: string | null;
  items: OfferItem[];
  listing?: { id: string; title: string; price: number | null; currency: string; status: ListingStatus; type: ListingType; game: { name: string; color: string; iconUrl?: string | null }; media: Media[] } | null;
  trade?: { id: string; status: TradeStatus } | null;
}

export interface Review {
  id: string;
  authorId: string;
  rating: number;
  comment?: string | null;
  createdAt: string;
  author?: MiniUser;
  trade?: { listing?: { id: string; title: string } | null };
}

export interface Trade {
  id: string;
  offerId: string;
  partyAId: string;
  partyBId: string;
  partyA: MiniUser;
  partyB: MiniUser;
  status: TradeStatus;
  partyAConfirmed: boolean;
  partyBConfirmed: boolean;
  escrowStatus: string;
  conversationId?: string | null;
  cancelReason?: string | null;
  completedAt?: string | null;
  createdAt: string;
  offer: { items: OfferItem[]; message?: string | null };
  listing?: Offer['listing'];
  reviews: Review[];
}

export type MessageType = 'TEXT' | 'IMAGE' | 'FILE' | 'SYSTEM' | 'OFFER';

export interface Message {
  id: string;
  conversationId: string;
  senderId?: string | null;
  sender?: MiniUser | null;
  type: MessageType;
  body: string;
  attachmentUrl?: string | null;
  attachmentName?: string | null;
  attachmentSize?: number | null;
  attachmentMime?: string | null;
  meta?: { offerId?: string; tradeId?: string; status?: string } | null;
  deletedAt?: string | null;
  createdAt: string;
  pending?: boolean;
}

export interface ConversationSummary {
  id: string;
  type: 'DIRECT' | 'LISTING_PUBLIC';
  listing?: { id: string; title: string; status: ListingStatus; media: { thumbUrl?: string | null; url: string }[] } | null;
  other: MiniUser | null;
  otherLastReadAt?: string | null;
  lastMessage?: Message | null;
  lastMessageAt: string;
  unread: number;
  muted: boolean;
}

export interface ConversationDetail extends Page<Message> {
  conversation: { id: string; type: 'DIRECT' | 'LISTING_PUBLIC'; listingId?: string | null };
  participants: { userId: string; lastReadAt?: string | null; user: MiniUser; isOnline: boolean }[];
}

export type NotificationType =
  | 'NEW_OFFER' | 'OFFER_UPDATE' | 'MESSAGE' | 'PRICE_CHANGE' | 'LISTING_COMMENT' | 'TRADE_UPDATE' | 'TRADE_COMPLETED' | 'REVIEW' | 'BADGE' | 'SYSTEM';

export interface AppNotification {
  id: string;
  type: NotificationType;
  title: string;
  body: string;
  data?: { listingId?: string; conversationId?: string; offerId?: string; tradeId?: string; userId?: string; [k: string]: unknown } | null;
  readAt?: string | null;
  createdAt: string;
}

export interface HomeData {
  latest: Listing[];
  featured: Listing[];
  popularGames: Game[];
  recentTrades: {
    id: string;
    completedAt: string;
    partyA: Pick<MiniUser, 'id' | 'username' | 'displayName' | 'avatarUrl'>;
    partyB: Pick<MiniUser, 'id' | 'username' | 'displayName' | 'avatarUrl'>;
    listing?: { id: string; title: string; price: number | null; currency: string; game: { name: string; iconUrl?: string | null; color: string } } | null;
  }[];
  trendingItems: (CatalogItem & { listings: number; views: number; minPrice: number | null; game: { id: string; name: string; slug: string; color: string } })[];
  featuredSellers: MiniUser[];
}

export interface MyStats {
  xp: number;
  level: number;
  trustScore: number;
  nextLevelXp: number;
  currentLevelXp: number;
  activeListings: number;
  pendingIncoming: number;
  activeTrades: number;
}

export interface UploadResult {
  url: string;
  thumbUrl?: string;
  width?: number;
  height?: number;
  mime: string;
  size: number;
  name: string;
  type: 'IMAGE' | 'VIDEO' | 'FILE';
}

import { useInfiniteQuery, useMutation, useQuery, useQueryClient, type InfiniteData } from '@tanstack/react-query';
import { api, qs } from './client';
import { useAuth, useIsAuthed } from '@/store/auth';
import type {
  AppNotification, CatalogItem, ConversationDetail, ConversationSummary, Game, HomeData, Listing, ListingDetail,
  Me, Message, MyStats, Offer, Page, PublicUser, Review, Trade,
} from './types';

export const keys = {
  home: ['home'] as const,
  games: ['games'] as const,
  game: (slug: string) => ['game', slug] as const,
  listings: (f: object) => ['listings', f] as const,
  listing: (id: string) => ['listing', id] as const,
  me: ['me'] as const,
  myStats: ['me', 'stats'] as const,
  user: (h: string) => ['user', h] as const,
  conversations: ['conversations'] as const,
  messages: (id: string) => ['messages', id] as const,
  notifications: ['notifications'] as const,
  offers: (box: string, status?: string) => ['offers', box, status] as const,
  offer: (id: string) => ['offer', id] as const,
  trades: (status?: string) => ['trades', status] as const,
  trade: (id: string) => ['trade', id] as const,
};

function usePaged<T>(key: readonly unknown[], path: string, params: Record<string, unknown> = {}, enabled = true, persist = false) {
  const q = useInfiniteQuery({
    queryKey: [...key, params],
    queryFn: ({ pageParam }) => api<Page<T>>(`${path}${qs({ ...params, cursor: pageParam })}`),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
    enabled,
    meta: { persist },
  });
  return { ...q, items: q.data?.pages.flatMap((p) => p.items) ?? [] };
}

// ─────────── Katalog & ana sayfa ───────────
export const useHome = () => useQuery({ queryKey: keys.home, queryFn: () => api<HomeData>('/home'), meta: { persist: true } });
export const useGames = () =>
  useQuery({ queryKey: keys.games, queryFn: () => api<{ items: Game[] }>('/games').then((r) => r.items), staleTime: 5 * 60_000, meta: { persist: true } });
export const useGame = (slug?: string) =>
  useQuery({ queryKey: keys.game(slug ?? ''), queryFn: () => api<Game>(`/games/${slug}`), enabled: !!slug, staleTime: 5 * 60_000, meta: { persist: true } });
export const useCatalogItems = (gameId?: string, q?: string, categoryId?: string) =>
  useQuery({
    queryKey: ['items', gameId, q, categoryId],
    queryFn: () => api<{ items: CatalogItem[] }>(`/games/${gameId}/items${qs({ q, categoryId })}`).then((r) => r.items),
    enabled: !!gameId,
  });
export const useSuggest = (q: string) =>
  useQuery({
    queryKey: ['suggest', q],
    queryFn: () => api<{ games: Game[]; items: (CatalogItem & { game: { id: string; name: string } })[]; users: PublicUser[] }>(`/home/suggest${qs({ q })}`),
    enabled: q.trim().length >= 2,
    staleTime: 60_000,
  });

// ─────────── İlanlar ───────────
export interface ListingFilters {
  q?: string;
  gameId?: string;
  serverId?: string;
  categoryId?: string;
  categorySlug?: string;
  itemId?: string;
  sellerId?: string;
  type?: 'SELL' | 'BUY' | 'TRADE';
  acceptsTrade?: boolean;
  following?: boolean;
  minPrice?: number;
  maxPrice?: number;
  sort?: 'newest' | 'price_asc' | 'price_desc' | 'popular';
}
export const useListings = (f: ListingFilters, enabled = true) => usePaged<Listing>(['listings'], '/listings', f as Record<string, unknown>, enabled);
export const useMyListings = (status: string) => usePaged<Listing>(['listings', 'mine'], '/listings/mine', { status });
export const useListing = (id?: string) => useQuery({ queryKey: keys.listing(id ?? ''), queryFn: () => api<ListingDetail>(`/listings/${id}`), enabled: !!id });
export const useSimilar = (id?: string) =>
  useQuery({ queryKey: ['similar', id], queryFn: () => api<{ items: Listing[] }>(`/listings/${id}/similar`).then((r) => r.items), enabled: !!id });
export const usePriceHistory = (id?: string) =>
  useQuery({ queryKey: ['price-history', id], queryFn: () => api<{ items: { price: number; createdAt: string }[] }>(`/listings/${id}/price-history`).then((r) => r.items), enabled: !!id });

/** Favori: iyimser (optimistic) güncelleme ile anında geri bildirim */
export function useToggleFavorite() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, on }: { id: string; on: boolean }) => api(`/favorites/${id}`, { method: on ? 'POST' : 'DELETE' }),
    onMutate: async ({ id, on }) => {
      const patch = (l: Listing | ListingDetail) => (l.id === id ? { ...l, isFavorited: on, favoriteCount: l.favoriteCount + (on ? 1 : -1) } : l);
      qc.setQueryData<ListingDetail>(keys.listing(id), (d) => (d ? (patch(d) as ListingDetail) : d));
      qc.setQueriesData<InfiniteData<Page<Listing>>>({ queryKey: ['listings'] }, (d) =>
        d?.pages ? { ...d, pages: d.pages.map((p) => ({ ...p, items: p.items.map((l) => patch(l) as Listing) })) } : d,
      );
    },
    onSettled: () => qc.invalidateQueries({ queryKey: ['favorites'] }),
  });
}

// ─────────── Kullanıcı ───────────
export const useMe = () => {
  const authed = useIsAuthed();
  const setUser = useAuth((s) => s.setUser);
  return useQuery({
    queryKey: keys.me,
    queryFn: async () => {
      const r = await api<{ user: Me }>('/auth/me');
      setUser(r.user);
      return r.user;
    },
    enabled: authed,
    meta: { persist: true },
  });
};
export const useMyStats = () => useQuery({ queryKey: keys.myStats, queryFn: () => api<MyStats>('/users/me/stats'), enabled: useIsAuthed() });
export const useUser = (handle?: string) => useQuery({ queryKey: keys.user(handle ?? ''), queryFn: () => api<PublicUser>(`/users/${handle}`), enabled: !!handle });
export const useUserReviews = (id?: string) => usePaged<Review>(['reviews', id], `/users/${id}/reviews`, {}, !!id);
export const useFavorites = () => usePaged<Listing>(['favorites'], '/users/me/favorites', {}, useIsAuthed());
export const useFollowing = () =>
  useQuery({ queryKey: ['favorites', 'following'], queryFn: () => api<{ users: PublicUser[]; games: Game[] }>('/users/me/following'), enabled: useIsAuthed() });

// ─────────── Sohbet ───────────
export const useConversations = () => usePaged<ConversationSummary>(keys.conversations, '/conversations', {}, useIsAuthed(), true);
export const useUnreadMessages = () =>
  useQuery({ queryKey: ['conversations', 'unread'], queryFn: () => api<{ unread: number }>('/conversations/unread-count').then((r) => r.unread), enabled: useIsAuthed(), refetchInterval: 120_000 });
export function useMessages(conversationId?: string) {
  const q = useInfiniteQuery({
    queryKey: keys.messages(conversationId ?? ''),
    queryFn: ({ pageParam }) => api<ConversationDetail>(`/conversations/${conversationId}/messages${qs({ before: pageParam })}`),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
    enabled: !!conversationId,
  });
  return { ...q, items: q.data?.pages.flatMap((p) => p.items) ?? [], meta: q.data?.pages[0] };
}
export const sendMessageReq = (conversationId: string, body: Partial<Message>) =>
  api<Message>(`/conversations/${conversationId}/messages`, { method: 'POST', body });

// ─────────── Bildirimler ───────────
export function useNotifications() {
  const authed = useIsAuthed();
  const q = useInfiniteQuery({
    queryKey: keys.notifications,
    queryFn: ({ pageParam }) => api<Page<AppNotification> & { unreadCount: number }>(`/notifications${qs({ cursor: pageParam })}`),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
    enabled: authed,
  });
  return { ...q, items: q.data?.pages.flatMap((p) => p.items) ?? [], unreadCount: q.data?.pages[0]?.unreadCount ?? 0 };
}

// ─────────── Takas ───────────
export const useOffers = (box: 'incoming' | 'outgoing', status?: string) => usePaged<Offer>(['offers', box], '/offers', { box, status }, useIsAuthed());
export const useOffer = (id?: string) => useQuery({ queryKey: keys.offer(id ?? ''), queryFn: () => api<Offer>(`/offers/${id}`), enabled: !!id });
export const useTrades = (status?: string) => usePaged<Trade>(['trades'], '/trades', { status }, useIsAuthed());
export const useTrade = (id?: string) => useQuery({ queryKey: keys.trade(id ?? ''), queryFn: () => api<Trade>(`/trades/${id}`), enabled: !!id });

/** Basit mutasyon yardımcısı: başarıda verilen sorguları geçersiz kılar */
export function useAction<TVars, TRes = unknown>(fn: (v: TVars) => Promise<TRes>, invalidate: readonly unknown[][] = []) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: () => invalidate.forEach((k) => qc.invalidateQueries({ queryKey: k })),
  });
}

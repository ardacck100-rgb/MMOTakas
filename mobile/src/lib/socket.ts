import { io, type Socket } from 'socket.io-client';
import { API_URL } from './config';
import { queryClient } from './queryClient';
import { useAuth } from '@/store/auth';
import { keys } from '@/api/hooks';
import type { AppNotification, InfiniteMessages, Message } from './socketTypes';

let socket: Socket | null = null;
type Listener = (n: AppNotification) => void;
const notificationListeners = new Set<Listener>();
export const onInAppNotification = (fn: Listener) => {
  notificationListeners.add(fn);
  return () => {
    notificationListeners.delete(fn);
  };
};

/** Kimlik doğrulanınca bağlanır; gelen olaylar react-query önbelleğine işlenir. */
export function connectSocket() {
  const token = useAuth.getState().accessToken;
  if (!token) return;
  if (socket?.connected) return socket;
  socket?.disconnect();
  socket = io(API_URL, {
    transports: ['websocket'],
    auth: (cb) => cb({ token: useAuth.getState().accessToken }),
    reconnectionDelay: 1000,
    reconnectionDelayMax: 15000,
  });

  socket.on('message:new', (m: Message) => {
    queryClient.setQueryData<InfiniteMessages>(keys.messages(m.conversationId), (d) => {
      if (!d?.pages?.length) return d;
      const first = d.pages[0]!;
      if (first.items.some((x) => x.id === m.id)) return d;
      // Aynı gövdeye sahip iyimser (pending) mesajı gerçek mesajla değiştir
      const withoutPending = first.items.filter((x) => !(x.pending && x.body === m.body && x.senderId === m.senderId));
      return { ...d, pages: [{ ...first, items: [m, ...withoutPending] }, ...d.pages.slice(1)] };
    });
    queryClient.invalidateQueries({ queryKey: keys.conversations });
  });
  socket.on('message:deleted', ({ conversationId }: { conversationId: string }) =>
    queryClient.invalidateQueries({ queryKey: keys.messages(conversationId) }),
  );
  socket.on('message:read', ({ conversationId }: { conversationId: string }) =>
    queryClient.invalidateQueries({ queryKey: keys.messages(conversationId) }),
  );
  socket.on('conversation:update', () => queryClient.invalidateQueries({ queryKey: keys.conversations }));
  socket.on('notification:new', (n: AppNotification) => {
    queryClient.invalidateQueries({ queryKey: keys.notifications });
    notificationListeners.forEach((fn) => fn(n));
  });
  socket.on('offer:update', (o: { id: string }) => {
    queryClient.invalidateQueries({ queryKey: ['offers'] });
    queryClient.invalidateQueries({ queryKey: keys.offer(o.id) });
    queryClient.invalidateQueries({ queryKey: keys.myStats });
  });
  socket.on('trade:update', (t: { id: string }) => {
    queryClient.invalidateQueries({ queryKey: ['trades'] });
    queryClient.invalidateQueries({ queryKey: keys.trade(t.id) });
  });
  socket.on('session:revoked', () => void useAuth.getState().clear());
  return socket;
}

export const disconnectSocket = () => {
  socket?.disconnect();
  socket = null;
};
export const getSocket = () => socket;

export function joinConversation(conversationId: string) {
  socket?.emit('conversation:join', { conversationId });
  return () => socket?.emit('conversation:leave', { conversationId });
}

export const emitTyping = (conversationId: string, isTyping: boolean) => socket?.emit('typing', { conversationId, isTyping });

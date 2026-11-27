import type { Server } from 'socket.io';

/**
 * Socket.IO sunucusuna servis katmanından erişim noktası.
 * Servisler doğrudan socket.ts'i import etmez — döngüsel bağımlılık ve test kolaylığı için.
 */
let io: Server | null = null;
const onlineCounts = new Map<string, number>();

export const setIO = (server: Server) => {
  io = server;
};

export const userRoom = (userId: string) => `user:${userId}`;
export const convRoom = (conversationId: string) => `conv:${conversationId}`;

export function emitToUser(userId: string, event: string, payload: unknown) {
  io?.to(userRoom(userId)).emit(event, payload);
}

export function emitToConversation(conversationId: string, event: string, payload: unknown) {
  io?.to(convRoom(conversationId)).emit(event, payload);
}

export function markOnline(userId: string, delta: 1 | -1) {
  const n = (onlineCounts.get(userId) ?? 0) + delta;
  if (n <= 0) onlineCounts.delete(userId);
  else onlineCounts.set(userId, n);
  return n > 0;
}

export const isOnline = (userId: string) => onlineCounts.has(userId);
export const onlineCount = () => onlineCounts.size;

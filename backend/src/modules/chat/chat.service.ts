import type { MessageType, Prisma } from '@prisma/client';
import { prisma } from '../../lib/prisma.js';
import { badRequest, forbidden, notFound } from '../../lib/errors.js';
import { miniUserSelect } from '../../lib/selects.js';
import { assertNotSpam } from '../../lib/antispam.js';
import { isOwnUpload } from '../../lib/storage.js';
import { emitToConversation, emitToUser, isOnline } from '../../realtime/bus.js';
import { notify } from '../notifications/notification.service.js';
import { notifyListingOwnerOfComment } from '../listings/listing.service.js';

const messageInclude = { sender: { select: miniUserSelect } } satisfies Prisma.MessageInclude;

const directKey = (a: string, b: string, listingId?: string | null) =>
  [...[a, b].sort(), listingId ?? ''].join(':');

export async function getOrCreateListingRoom(listingId: string) {
  const listing = await prisma.listing.findUnique({ where: { id: listingId }, select: { id: true, status: true } });
  if (!listing || listing.status === 'REMOVED') throw notFound('İlan');
  const existing = await prisma.conversation.findFirst({ where: { listingId, type: 'LISTING_PUBLIC' } });
  if (existing) return existing;
  return prisma.conversation.create({ data: { type: 'LISTING_PUBLIC', listingId } });
}

export async function getOrCreateDirect(userId: string, otherId: string, listingId?: string | null) {
  if (userId === otherId) throw badRequest('Kendinize mesaj gönderemezsiniz');
  const other = await prisma.user.findUnique({ where: { id: otherId }, select: { id: true, status: true } });
  if (!other || other.status === 'BANNED') throw notFound('Kullanıcı');
  if (listingId) {
    const l = await prisma.listing.findUnique({ where: { id: listingId }, select: { id: true } });
    if (!l) throw notFound('İlan');
  }
  const key = directKey(userId, otherId, listingId);
  const conv = await prisma.conversation.upsert({
    where: { directKey: key },
    create: {
      type: 'DIRECT',
      directKey: key,
      listingId: listingId ?? null,
      participants: { create: [{ userId }, { userId: otherId }] },
    },
    update: {},
  });
  return conv;
}

/** Erişim kontrolü: DIRECT için katılımcı olmak gerekir, LISTING_PUBLIC herkese açıktır. */
export async function assertAccess(conversationId: string, userId?: string) {
  const conv = await prisma.conversation.findUnique({ where: { id: conversationId } });
  if (!conv) throw notFound('Sohbet');
  if (conv.type === 'DIRECT') {
    if (!userId) throw forbidden();
    const p = await prisma.conversationParticipant.findUnique({ where: { conversationId_userId: { conversationId, userId } } });
    if (!p) throw forbidden();
  }
  return conv;
}

export async function listConversations(userId: string, cursor?: string, limit = 30) {
  const parts = await prisma.conversationParticipant.findMany({
    where: { userId, conversation: { type: 'DIRECT' } },
    orderBy: { conversation: { lastMessageAt: 'desc' } },
    take: limit + 1,
    ...(cursor ? { cursor: { conversationId_userId: { conversationId: cursor, userId } }, skip: 1 } : {}),
    include: {
      conversation: {
        include: {
          listing: { select: { id: true, title: true, status: true, media: { take: 1, orderBy: { sortOrder: 'asc' }, select: { thumbUrl: true, url: true } } } },
          participants: { where: { NOT: { userId } }, include: { user: { select: miniUserSelect } } },
          messages: { orderBy: { createdAt: 'desc' }, take: 1, include: messageInclude },
        },
      },
    },
  });
  const hasMore = parts.length > limit;
  const page = hasMore ? parts.slice(0, limit) : parts;
  const items = await Promise.all(
    page.map(async (p) => {
      const c = p.conversation;
      const unread = await prisma.message.count({
        where: { conversationId: c.id, NOT: { senderId: userId }, ...(p.lastReadAt ? { createdAt: { gt: p.lastReadAt } } : {}) },
      });
      const other = c.participants[0]?.user ?? null;
      return {
        id: c.id,
        type: c.type,
        listing: c.listing,
        other: other ? { ...other, isOnline: isOnline(other.id) } : null,
        otherLastReadAt: c.participants[0]?.lastReadAt ?? null,
        lastMessage: c.messages[0] ?? null,
        lastMessageAt: c.lastMessageAt,
        unread,
        muted: p.muted,
      };
    }),
  );
  return { items, nextCursor: hasMore ? page[page.length - 1]!.conversationId : null };
}

export async function getMessages(conversationId: string, userId: string | undefined, before?: string, limit = 40) {
  const conv = await assertAccess(conversationId, userId);
  const rows = await prisma.message.findMany({
    where: { conversationId, deletedAt: null },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    take: limit + 1,
    ...(before ? { cursor: { id: before }, skip: 1 } : {}),
    include: messageInclude,
  });
  const hasMore = rows.length > limit;
  const items = hasMore ? rows.slice(0, limit) : rows;
  const participants =
    conv.type === 'DIRECT'
      ? await prisma.conversationParticipant.findMany({
          where: { conversationId },
          select: { userId: true, lastReadAt: true, user: { select: miniUserSelect } },
        })
      : [];
  return {
    conversation: conv,
    participants: participants.map((p) => ({ ...p, isOnline: isOnline(p.userId) })),
    items,
    nextCursor: hasMore ? items[items.length - 1]!.id : null,
  };
}

export interface SendMessageInput {
  type: MessageType;
  body?: string;
  attachmentUrl?: string;
  attachmentName?: string;
  attachmentSize?: number;
  attachmentMime?: string;
  meta?: Record<string, unknown>;
}

export async function sendMessage(conversationId: string, senderId: string, input: SendMessageInput, opts: { system?: boolean } = {}) {
  const conv = await assertAccess(conversationId, senderId);
  const body = input.body ?? '';
  if (!opts.system) {
    if (input.type === 'SYSTEM' || input.type === 'OFFER') throw forbidden();
    if (input.type === 'TEXT' && !body.trim()) throw badRequest('Mesaj boş olamaz');
    if ((input.type === 'IMAGE' || input.type === 'FILE') && (!input.attachmentUrl || !isOwnUpload(input.attachmentUrl)))
      throw badRequest('Ek dosya platforma yüklenmiş olmalı');
    const sender = await prisma.user.findUniqueOrThrow({ where: { id: senderId }, select: { trustScore: true } });
    await assertNotSpam(senderId, body, sender.trustScore);
  }

  const now = new Date();
  const [message] = await prisma.$transaction([
    prisma.message.create({
      data: {
        conversationId,
        senderId,
        type: input.type,
        body,
        attachmentUrl: input.attachmentUrl,
        attachmentName: input.attachmentName,
        attachmentSize: input.attachmentSize,
        attachmentMime: input.attachmentMime,
        meta: (input.meta ?? undefined) as Prisma.InputJsonValue | undefined,
      },
      include: messageInclude,
    }),
    prisma.conversation.update({ where: { id: conversationId }, data: { lastMessageAt: now } }),
    // Gönderen için okundu işaretle
    ...(conv.type === 'DIRECT'
      ? [prisma.conversationParticipant.update({ where: { conversationId_userId: { conversationId, userId: senderId } }, data: { lastReadAt: now } })]
      : []),
  ]);

  emitToConversation(conversationId, 'message:new', message);

  if (conv.type === 'DIRECT') {
    const others = await prisma.conversationParticipant.findMany({ where: { conversationId, NOT: { userId: senderId } } });
    for (const p of others) {
      // Sohbet listesinin güncellenmesi için kullanıcı odasına da gönder
      emitToUser(p.userId, 'conversation:update', { conversationId, lastMessage: message });
      if (!p.muted && input.type !== 'OFFER') {
        void notify({
          userId: p.userId,
          type: 'MESSAGE',
          title: message.sender?.displayName ?? 'Yeni mesaj',
          body: input.type === 'TEXT' ? body.slice(0, 140) : input.type === 'IMAGE' ? '📷 Fotoğraf' : '📎 Dosya',
          data: { conversationId },
          push: !isOnline(p.userId),
        });
      }
    }
  } else if (conv.listingId) {
    void notifyListingOwnerOfComment(conv.listingId, senderId, body || '📷 Görsel');
  }
  return message;
}

export async function markRead(conversationId: string, userId: string) {
  await assertAccess(conversationId, userId);
  const at = new Date();
  await prisma.conversationParticipant.updateMany({ where: { conversationId, userId }, data: { lastReadAt: at } });
  emitToConversation(conversationId, 'message:read', { conversationId, userId, at });
  return { at };
}

export async function deleteMessage(messageId: string, userId: string) {
  const m = await prisma.message.findUnique({ where: { id: messageId } });
  if (!m || m.deletedAt) throw notFound('Mesaj');
  if (m.senderId !== userId) throw forbidden();
  await prisma.message.update({ where: { id: messageId }, data: { deletedAt: new Date(), body: '', attachmentUrl: null } });
  emitToConversation(m.conversationId, 'message:deleted', { id: messageId, conversationId: m.conversationId });
}

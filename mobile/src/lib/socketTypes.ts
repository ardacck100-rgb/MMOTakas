import type { InfiniteData } from '@tanstack/react-query';
import type { ConversationDetail } from '@/api/types';
export type { AppNotification, Message } from '@/api/types';
export type InfiniteMessages = InfiniteData<ConversationDetail>;

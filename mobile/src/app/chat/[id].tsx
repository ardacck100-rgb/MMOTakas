import { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, FlatList, KeyboardAvoidingView, Linking, Platform, StyleSheet, Text, TextInput, View } from 'react-native';
import { router, useLocalSearchParams, useNavigation } from 'expo-router';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import * as DocumentPicker from 'expo-document-picker';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useQueryClient } from '@tanstack/react-query';
import Animated, { FadeIn, FadeInUp } from 'react-native-reanimated';
import { useTranslation } from 'react-i18next';
import { Screen } from '@/components/Screen';
import { Avatar } from '@/components/Avatar';
import { Loader, ErrorState } from '@/components/Common';
import { PressableScale } from '@/components/PressableScale';
import { keys, sendMessageReq, useMessages } from '@/api/hooks';
import { api, errorMessage, upload } from '@/api/client';
import { emitTyping, getSocket, joinConversation } from '@/lib/socket';
import { useAuth, useIsAuthed } from '@/store/auth';
import type { InfiniteMessages } from '@/lib/socketTypes';
import type { Message } from '@/api/types';
import { colors } from '@/theme';
import { clockTime, fileSize, timeAgo } from '@/lib/format';

const QUICK_EMOJI = ['👍', '🤝', '🔥', '😂', '💰', '⚔️', '✅', '❤️'];

export default function ChatScreen() {
  const { id, public: isPublicParam, title } = useLocalSearchParams<{ id: string; public?: string; title?: string }>();
  const { t } = useTranslation();
  const nav = useNavigation();
  const insets = useSafeAreaInsets();
  const qc = useQueryClient();
  const authed = useIsAuthed();
  const myId = useAuth((s) => s.user?.id);
  const { items, meta, isLoading, error, fetchNextPage, hasNextPage, isFetchingNextPage, refetch } = useMessages(id);
  const [text, setText] = useState('');
  const [typingUsers, setTypingUsers] = useState<Set<string>>(new Set());
  const [showEmoji, setShowEmoji] = useState(false);
  const typingTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const isPublic = meta?.conversation.type === 'LISTING_PUBLIC' || isPublicParam === '1';
  const other = meta?.participants.find((p) => p.userId !== myId);

  useEffect(() => {
    nav.setOptions({
      headerTitle: () =>
        other ? (
          <PressableScale style={styles.headerUser} onPress={() => router.push(`/user/${other.user.username}`)}>
            <Avatar name={other.user.displayName} url={other.user.avatarUrl} size={34} online={other.isOnline} />
            <View>
              <Text style={styles.headerName}>{other.user.displayName}</Text>
              <Text style={styles.headerSub}>{typingUsers.size ? t('chat.typing') : other.isOnline ? t('common.online') : `@${other.user.username}`}</Text>
            </View>
          </PressableScale>
        ) : (
          <Text style={styles.headerName} numberOfLines={1}>{isPublic ? `💬 ${title ?? t('listing.publicChat')}` : t('chat.title')}</Text>
        ),
      headerRight: () =>
        meta?.conversation.listingId ? (
          <MaterialCommunityIcons name="tag-outline" size={22} color={colors.text} onPress={() => router.push(`/listing/${meta.conversation.listingId}`)} style={{ padding: 6 }} />
        ) : null,
    });
  }, [nav, other, typingUsers, isPublic, title, meta?.conversation.listingId, t]);

  // Odaya katıl, yazıyor olaylarını dinle, okundu bilgisini gönder
  useEffect(() => {
    if (!id || !authed) return;
    const leave = joinConversation(id);
    const s = getSocket();
    const onTyping = (e: { conversationId: string; userId: string; isTyping: boolean }) => {
      if (e.conversationId !== id || e.userId === myId) return;
      setTypingUsers((prev) => {
        const n = new Set(prev);
        e.isTyping ? n.add(e.userId) : n.delete(e.userId);
        return n;
      });
    };
    s?.on('typing', onTyping);
    return () => {
      s?.off('typing', onTyping);
      leave();
    };
  }, [id, authed, myId]);

  useEffect(() => {
    if (!id || !authed || isPublic || !items.length) return;
    const last = items[0];
    if (last && last.senderId !== myId) {
      void api(`/conversations/${id}/read`, { method: 'POST' }).then(() => {
        qc.invalidateQueries({ queryKey: keys.conversations });
        qc.invalidateQueries({ queryKey: ['conversations', 'unread'] });
      }).catch(() => undefined);
    }
  }, [id, items[0]?.id, authed, isPublic, myId]); // eslint-disable-line react-hooks/exhaustive-deps

  const otherReadAt = other?.lastReadAt ? new Date(other.lastReadAt).getTime() : 0;

  const pushOptimistic = (m: Message) =>
    qc.setQueryData<InfiniteMessages>(keys.messages(id!), (d) =>
      d?.pages?.length ? { ...d, pages: [{ ...d.pages[0]!, items: [m, ...d.pages[0]!.items] }, ...d.pages.slice(1)] } : d,
    );

  const send = async (body: Partial<Message>) => {
    if (!authed) return router.push('/auth/login');
    const temp: Message = { id: `tmp-${Date.now()}`, conversationId: id!, senderId: myId, type: 'TEXT', body: '', createdAt: new Date().toISOString(), pending: true, ...body };
    pushOptimistic(temp);
    try {
      await sendMessageReq(id!, body);
    } catch (e) {
      qc.setQueryData<InfiniteMessages>(keys.messages(id!), (d) =>
        d ? { ...d, pages: d.pages.map((p) => ({ ...p, items: p.items.filter((x) => x.id !== temp.id) })) } : d,
      );
      Alert.alert(t('common.error'), errorMessage(e));
    } finally {
      // Socket bağlı değilse listeyi tazele
      if (!getSocket()?.connected) void refetch();
    }
  };

  const sendText = () => {
    const body = text.trim();
    if (!body) return;
    setText('');
    setShowEmoji(false);
    emitTyping(id!, false);
    void send({ type: 'TEXT', body });
  };

  const onChange = (v: string) => {
    setText(v);
    if (!authed) return;
    emitTyping(id!, true);
    if (typingTimer.current) clearTimeout(typingTimer.current);
    typingTimer.current = setTimeout(() => emitTyping(id!, false), 2500);
  };

  const attachImage = async () => {
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.8 });
    if (r.canceled) return;
    const a = r.assets[0]!;
    try {
      const up = await upload('chat', { uri: a.uri, name: a.fileName ?? undefined, mimeType: a.mimeType ?? undefined });
      await send({ type: 'IMAGE', attachmentUrl: up.url, attachmentName: up.name, attachmentSize: up.size, attachmentMime: up.mime });
    } catch (e) {
      Alert.alert(t('common.error'), errorMessage(e));
    }
  };

  const attachFile = async () => {
    const r = await DocumentPicker.getDocumentAsync({ type: ['application/pdf', 'application/zip', 'image/*'], copyToCacheDirectory: true });
    if (r.canceled) return;
    const a = r.assets[0]!;
    try {
      const up = await upload('chat', { uri: a.uri, name: a.name, mimeType: a.mimeType ?? undefined });
      await send({ type: up.type === 'IMAGE' ? 'IMAGE' : 'FILE', attachmentUrl: up.url, attachmentName: up.name, attachmentSize: up.size, attachmentMime: up.mime });
    } catch (e) {
      Alert.alert(t('common.error'), errorMessage(e));
    }
  };

  const renderItem = useMemo(
    () =>
      ({ item, index }: { item: Message; index: number }) => {
        const mine = item.senderId === myId;
        const prev = items[index + 1];
        const showAvatar = !mine && (isPublic || !prev || prev.senderId !== item.senderId);
        if (item.type === 'SYSTEM') {
          return (
            <Animated.View entering={FadeIn} style={styles.system}>
              <Text style={styles.systemText}>{item.body}</Text>
              {item.meta?.tradeId && <Text style={styles.link} onPress={() => router.push(`/trade/${item.meta!.tradeId}`)}>{t('offer.goTrade')} ›</Text>}
            </Animated.View>
          );
        }
        if (item.type === 'OFFER') {
          return (
            <Animated.View entering={FadeInUp} style={[styles.offerCard, mine ? { alignSelf: 'flex-end' } : { alignSelf: 'flex-start' }]}>
              <View style={styles.offerHead}>
                <MaterialCommunityIcons name="handshake" size={18} color={colors.gold} />
                <Text style={styles.offerTitle}>{t('chat.offerCard')}</Text>
              </View>
              {!!item.body && <Text style={styles.msgText}>{item.body}</Text>}
              <PressableScale style={styles.offerBtn} onPress={() => router.push(`/offer/${item.meta?.offerId}`)}>
                <Text style={styles.offerBtnText}>{t('chat.viewOffer')}</Text>
              </PressableScale>
              <Text style={styles.time}>{clockTime(item.createdAt)}</Text>
            </Animated.View>
          );
        }
        const read = mine && !isPublic && otherReadAt >= new Date(item.createdAt).getTime();
        return (
          <View style={[styles.msgRow, mine && { justifyContent: 'flex-end' }]}>
            {!mine && <View style={{ width: 30 }}>{showAvatar && item.sender && <Avatar name={item.sender.displayName} url={item.sender.avatarUrl} size={28} />}</View>}
            <View style={[styles.bubble, mine ? styles.mine : styles.theirs, item.pending && { opacity: 0.6 }]}>
              {isPublic && !mine && item.sender && <Text style={styles.senderName} onPress={() => router.push(`/user/${item.sender!.username}`)}>{item.sender.displayName}</Text>}
              {item.deletedAt ? (
                <Text style={[styles.msgText, { fontStyle: 'italic', opacity: 0.6 }]}>{t('chat.deleted')}</Text>
              ) : item.type === 'IMAGE' && item.attachmentUrl ? (
                <PressableScale onPress={() => Linking.openURL(item.attachmentUrl!)}>
                  <Image source={{ uri: item.attachmentUrl }} style={styles.image} contentFit="cover" cachePolicy="memory-disk" />
                </PressableScale>
              ) : item.type === 'FILE' ? (
                <PressableScale style={styles.file} onPress={() => item.attachmentUrl && Linking.openURL(item.attachmentUrl)}>
                  <MaterialCommunityIcons name="file-document-outline" size={26} color={colors.text} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.msgText} numberOfLines={1}>{item.attachmentName}</Text>
                    <Text style={styles.time}>{fileSize(item.attachmentSize)}</Text>
                  </View>
                </PressableScale>
              ) : (
                <Text style={styles.msgText} selectable>{item.body}</Text>
              )}
              <View style={styles.metaRow}>
                <Text style={styles.time}>{clockTime(item.createdAt)}</Text>
                {mine && !isPublic && (
                  <MaterialCommunityIcons name={item.pending ? 'clock-outline' : read ? 'check-all' : 'check'} size={14} color={read ? colors.accent : 'rgba(255,255,255,0.6)'} />
                )}
              </View>
            </View>
          </View>
        );
      },
    [items, myId, isPublic, otherReadAt, t],
  );

  if (isLoading) return <Screen edges={[]}><Loader /></Screen>;
  if (error) return <Screen edges={[]}><ErrorState message={(error as Error).message} onRetry={refetch} /></Screen>;

  return (
    <Screen edges={[]}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={90} style={{ flex: 1 }}>
        {isPublic && <Text style={styles.publicHint}>🔓 {t('chat.publicHint')}</Text>}
        <FlatList
          data={items}
          inverted
          keyExtractor={(m) => m.id}
          renderItem={renderItem}
          contentContainerStyle={{ padding: 12, gap: 6 }}
          onEndReached={() => hasNextPage && !isFetchingNextPage && fetchNextPage()}
          onEndReachedThreshold={0.4}
          ListFooterComponent={isFetchingNextPage ? <Loader /> : null}
          ListEmptyComponent={<Text style={[styles.publicHint, { transform: [{ scaleY: -1 }] }]}>👋 {timeAgo(new Date())}</Text>}
          removeClippedSubviews
          maxToRenderPerBatch={15}
          windowSize={11}
        />
        {typingUsers.size > 0 && <Text style={styles.typing}>{t('chat.typing')}</Text>}
        {showEmoji && (
          <View style={styles.emojiRow}>
            {QUICK_EMOJI.map((e) => <Text key={e} style={styles.emoji} onPress={() => setText((v) => v + e)}>{e}</Text>)}
          </View>
        )}
        <View style={[styles.composer, { paddingBottom: insets.bottom + 8 }]}>
          {authed ? (
            <>
              <MaterialCommunityIcons name="emoticon-outline" size={24} color={colors.textMuted} onPress={() => setShowEmoji((v) => !v)} />
              <MaterialCommunityIcons name="image-outline" size={24} color={colors.textMuted} onPress={attachImage} />
              {!isPublic && <MaterialCommunityIcons name="paperclip" size={22} color={colors.textMuted} onPress={attachFile} />}
              <TextInput
                value={text}
                onChangeText={onChange}
                placeholder={t('chat.placeholder')}
                placeholderTextColor={colors.textDim}
                style={styles.input}
                multiline
                maxLength={2000}
              />
              <PressableScale haptic style={[styles.sendBtn, !text.trim() && { opacity: 0.5 }]} onPress={sendText} disabled={!text.trim()}>
                <MaterialCommunityIcons name="send" size={20} color="#fff" />
              </PressableScale>
            </>
          ) : (
            <Text style={styles.link} onPress={() => router.push('/auth/login')}>{t('common.loginRequired')} ›</Text>
          )}
        </View>
      </KeyboardAvoidingView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  headerUser: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  headerName: { color: colors.text, fontWeight: '800', fontSize: 16, maxWidth: 220 },
  headerSub: { color: colors.textMuted, fontSize: 11 },
  msgRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 6 },
  bubble: { maxWidth: '78%', paddingHorizontal: 12, paddingVertical: 8, borderRadius: 18 },
  mine: { backgroundColor: colors.primary, borderBottomRightRadius: 6 },
  theirs: { backgroundColor: colors.surfaceHigh, borderBottomLeftRadius: 6, borderWidth: 1, borderColor: colors.glassBorder },
  senderName: { color: colors.accent, fontWeight: '800', fontSize: 12, marginBottom: 2 },
  msgText: { color: '#fff', fontSize: 15, lineHeight: 20 },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-end', marginTop: 2 },
  time: { color: 'rgba(255,255,255,0.6)', fontSize: 10 },
  image: { width: 220, height: 220, borderRadius: 12 },
  file: { flexDirection: 'row', alignItems: 'center', gap: 8, minWidth: 180 },
  system: { alignSelf: 'center', alignItems: 'center', backgroundColor: 'rgba(255,255,255,0.06)', paddingHorizontal: 14, paddingVertical: 8, borderRadius: 14, marginVertical: 6, maxWidth: '90%' },
  systemText: { color: colors.textMuted, fontSize: 12, textAlign: 'center' },
  link: { color: colors.primaryLight, fontWeight: '800', fontSize: 13, marginTop: 4, textAlign: 'center' },
  offerCard: { width: '80%', padding: 14, borderRadius: 18, gap: 8, backgroundColor: 'rgba(255,213,79,0.08)', borderWidth: 1, borderColor: 'rgba(255,213,79,0.4)' },
  offerHead: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  offerTitle: { color: colors.gold, fontWeight: '900' },
  offerBtn: { backgroundColor: 'rgba(255,213,79,0.18)', borderRadius: 10, paddingVertical: 8, alignItems: 'center' },
  offerBtnText: { color: colors.gold, fontWeight: '800' },
  publicHint: { color: colors.textMuted, fontSize: 12, textAlign: 'center', padding: 8 },
  typing: { color: colors.accent, fontSize: 12, paddingHorizontal: 16, paddingBottom: 4, fontStyle: 'italic' },
  emojiRow: { flexDirection: 'row', justifyContent: 'space-around', paddingVertical: 8, borderTopWidth: StyleSheet.hairlineWidth, borderColor: colors.glassBorder },
  emoji: { fontSize: 26 },
  composer: { flexDirection: 'row', alignItems: 'flex-end', gap: 10, paddingHorizontal: 12, paddingTop: 8, borderTopWidth: StyleSheet.hairlineWidth, borderColor: colors.glassBorder, backgroundColor: 'rgba(11,13,23,0.96)' },
  input: { flex: 1, color: colors.text, fontSize: 15, maxHeight: 120, minHeight: 40, paddingHorizontal: 14, paddingVertical: 10, borderRadius: 20, backgroundColor: colors.glassStrong },
  sendBtn: { width: 42, height: 42, borderRadius: 21, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
});

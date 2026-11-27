import { Platform, StyleSheet, View } from 'react-native';
import { Tabs, router } from 'expo-router';
import { BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { colors, gradients } from '@/theme';
import { useUnreadMessages } from '@/api/hooks';
import { useIsAuthed } from '@/store/auth';
import { PressableScale } from '@/components/PressableScale';

function CreateButton() {
  const authed = useIsAuthed();
  return (
    <PressableScale haptic style={styles.fabWrap} onPress={() => router.push(authed ? '/listing/new' : '/auth/login')}>
      <LinearGradient colors={gradients.neon} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.fab}>
        <MaterialCommunityIcons name="plus" size={30} color="#fff" />
      </LinearGradient>
    </PressableScale>
  );
}

export default function TabsLayout() {
  const { t } = useTranslation();
  const unread = useUnreadMessages().data ?? 0;
  const insets = useSafeAreaInsets();
  const icon = (name: string) => ({ color, focused }: { color: string; focused: boolean }) => (
    <MaterialCommunityIcons name={(focused ? name : `${name}-outline`) as never} size={24} color={color} />
  );
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.primaryLight,
        tabBarInactiveTintColor: colors.textDim,
        tabBarLabelStyle: { fontWeight: '700', fontSize: 11 },
        tabBarStyle: [styles.bar, { height: 62 + insets.bottom, paddingBottom: Math.max(insets.bottom, 6) }],
        tabBarBackground: () =>
          Platform.OS === 'web' ? (
            <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(11,13,23,0.95)' }]} />
          ) : (
            <BlurView intensity={40} tint="dark" experimentalBlurMethod="dimezisBlurView" style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(11,13,23,0.75)' }]} />
          ),
        lazy: true,
      }}
    >
      <Tabs.Screen name="index" options={{ title: t('tabs.home'), tabBarIcon: icon('home') }} />
      <Tabs.Screen name="explore" options={{ title: t('tabs.explore'), tabBarIcon: icon('compass') }} />
      <Tabs.Screen name="create" options={{ title: '', tabBarButton: () => <CreateButton /> }} />
      <Tabs.Screen
        name="messages"
        options={{ title: t('tabs.messages'), tabBarIcon: icon('message-text'), tabBarBadge: unread ? (unread > 99 ? '99+' : unread) : undefined, tabBarBadgeStyle: { backgroundColor: colors.danger } }}
      />
      <Tabs.Screen name="profile" options={{ title: t('tabs.profile'), tabBarIcon: icon('account-circle') }} />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  bar: { position: 'absolute', borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.glassBorder, backgroundColor: 'transparent', elevation: 0, paddingTop: 6 },
  fabWrap: { flex: 1, alignItems: 'center', justifyContent: 'center', top: -14 },
  fab: { width: 58, height: 58, borderRadius: 20, alignItems: 'center', justifyContent: 'center', shadowColor: colors.primary, shadowOpacity: 0.7, shadowRadius: 16, elevation: 10, borderWidth: 2, borderColor: 'rgba(255,255,255,0.2)' },
});

import { useState } from 'react';
import { Ionicons } from '@expo/vector-icons';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Redirect, router } from 'expo-router';
import { ApiErrorState, CustomHeader, EmptyState, LoadMoreButton, LoadingIndicator, TRANSACTION_PAGE_SIZE } from '@/components/fintech-ui';
import { colors, spacing } from '@/constants/design';
import { api } from '@/services/api';
import { usePaginatedApiResource } from '@/hooks/use-api-resource';
import { useAuth } from '@/hooks/use-auth';
import type { AppNotification } from '@/types/payment';

const icons: Record<AppNotification['kind'], keyof typeof Ionicons.glyphMap> = {
  verified: 'checkmark-circle-outline',
  detected: 'notifications-outline',
  sync: 'cloud-done-outline',
  permission: 'lock-closed-outline',
};

const iconColors: Record<AppNotification['kind'], string> = {
  verified: colors.success,
  detected: colors.primaryLight,
  sync: colors.success,
  permission: colors.warning,
};

export default function NotificationsScreen() {
  const { user, isReady } = useAuth();
  const {
    data: items,
    setData,
    loading,
    loadingMore,
    error,
    hasMore,
    loadMore,
    meta,
    setMeta,
    refresh,
  } = usePaginatedApiResource(api.notifications, TRANSACTION_PAGE_SIZE);
  const [updating, setUpdating] = useState(false);
  const notifications = items ?? [];
  const unreadCount = meta?.unreadCount ?? notifications.filter((item) => item.unread).length;

  const markAllRead = async () => {
    setUpdating(true);
    try {
      await api.markAllNotificationsRead();
      setData((current) => current?.map((item) => ({ ...item, unread: false })) ?? []);
      setMeta((current) => current ? { ...current, unreadCount: 0 } : current);
    } catch (cause) {
      Alert.alert('Could not update notifications', cause instanceof Error ? cause.message : 'Please try again.');
    } finally {
      setUpdating(false);
    }
  };

  const markRead = async (item: AppNotification) => {
    if (!item.unread) return;
    try {
      await api.markNotificationRead(item.id);
      setData((current) => current?.map((notice) => notice.id === item.id ? { ...notice, unread: false } : notice) ?? []);
    } catch (cause) {
      Alert.alert('Could not update notification', cause instanceof Error ? cause.message : 'Please try again.');
    }
  };

  if (!isReady) return <LoadingIndicator label="Checking your account…" />;
  if (!user) return <Redirect href="/login" />;

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView contentContainerStyle={styles.content}>
        <CustomHeader
          title="Notifications"
          subtitle={`${unreadCount} unread updates`}
          onBack={() => router.back()}
          right={unreadCount > 0 ? <Text onPress={() => { if (!updating) void markAllRead(); }} style={styles.markAll}>{updating ? 'Saving…' : 'Mark all read'}</Text> : null}
        />
        {loading ? <LoadingIndicator label="Loading notifications…" /> : null}
        {error ? <ApiErrorState message={error} onRetry={refresh} /> : null}
        {notifications.length ? (
          <View style={styles.list}>
            {notifications.map((item) => (
              <Pressable key={item.id} onPress={() => { void markRead(item); }} style={styles.item}>
                <View style={[styles.icon, { backgroundColor: `${iconColors[item.kind]}1A` }]}>
                  <Ionicons name={icons[item.kind]} size={18} color={iconColors[item.kind]} />
                </View>
                <View style={styles.copy}>
                  <View style={styles.titleRow}><Text style={styles.title}>{item.title}</Text>{item.unread ? <View style={styles.unreadDot} /> : null}</View>
                  <Text style={styles.description}>{item.description}</Text>
                  <Text style={styles.time}>{item.time}</Text>
                </View>
              </Pressable>
            ))}
          </View>
        ) : !loading && !error ? <EmptyState title="You’re all caught up" description="New alerts will appear after a manual sync." icon="notifications-outline" /> : null}
        <LoadMoreButton
          remaining={0}
          hasMore={hasMore}
          loading={loadingMore}
          onPress={() => { void loadMore(); }}
        />
        <Text style={styles.disclaimer}>Notifications are generated from data synced to your account. SMS alerts remain unverified.</Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.lg, paddingTop: spacing.md },
  markAll: { color: colors.primaryLight, fontSize: 11, fontWeight: '600' },
  list: { backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, borderRadius: 16, paddingHorizontal: 14 },
  item: { flexDirection: 'row', gap: 11, paddingVertical: 15, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  icon: { width: 39, height: 39, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  copy: { flex: 1 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  title: { color: colors.text, fontSize: 13, fontWeight: '700' },
  unreadDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.primaryLight },
  description: { color: colors.muted, fontSize: 12, lineHeight: 17, marginTop: 5 },
  time: { color: colors.faint, fontSize: 11, marginTop: 7 },
  disclaimer: { color: colors.faint, fontSize: 11, textAlign: 'center', marginTop: 18 },
});

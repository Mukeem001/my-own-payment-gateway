import { useCallback, useEffect, useState } from 'react';
import { Alert, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import {
  CustomButton,
  CustomHeader,
  CustomInput,
  EmptyState,
  LoadingIndicator,
  TransactionCard,
  ApiErrorState,
} from '@/components/fintech-ui';
import { colors, spacing } from '@/constants/design';
import { api } from '@/services/api';
import { useApiResource } from '@/hooks/use-api-resource';
import { useSmsPayments } from '@/hooks/use-sms-payments';
import { useAuth } from '@/hooks/use-auth';
import {
  acknowledgeQueuedNotificationAlerts,
  configureAutomaticNotificationSync,
  loadObservedNotificationApps,
  notificationAccessEnabled,
  openNotificationSettings,
  readQueuedNotificationAlerts,
} from '@/services/notification-monitor';
import {
  hasSmsReadPermission,
  readAuthorizedPaymentSms,
  requestSmsReadPermission,
} from '@/services/sms-monitor';
import { toSmsTransaction } from '@/utils/sms-transaction';

const EMPTY_NOTIFICATION_APPS: string[] = [];

export default function MonitorScreen() {
  const { user } = useAuth();
  const userId = user?.id;
  const { alerts, addAlerts, clearAlerts } = useSmsPayments();
  const { data: monitorSettings, loading: settingsLoading, error: settingsError, refresh: refreshSettings } = useApiResource(api.monitorSettings);
  const { data: savedTransactions, loading: transactionsLoading, error: transactionsError, refresh: refreshTransactions } = useApiResource(api.transactions);
  const [senderOverrides, setSenderOverrides] = useState<string[] | null>(null);
  const senders = senderOverrides ?? monitorSettings?.authorizedSenders ?? [];
  const [senderInput, setSenderInput] = useState('');
  const [permissionGranted, setPermissionGranted] = useState(false);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState('');
  const [lastSync, setLastSync] = useState<number | null>(null);
  const [notificationAccess, setNotificationAccess] = useState(false);
  const [notificationSources, setNotificationSources] = useState<{ packageName: string; appName: string }[]>([]);
  const [notificationAppOverrides, setNotificationAppOverrides] = useState<string[] | null>(null);
  const [notificationRefreshing, setNotificationRefreshing] = useState(false);
  const [notificationSyncing, setNotificationSyncing] = useState(false);
  const [notificationSaving, setNotificationSaving] = useState(false);
  const authorizedApps =
    notificationAppOverrides ?? monitorSettings?.authorizedNotificationApps ?? EMPTY_NOTIFICATION_APPS;

  const refreshNotificationSources = async () => {
    setNotificationRefreshing(true);
    try {
      const enabled = await notificationAccessEnabled();
      const sources = Platform.OS === 'android' ? await loadObservedNotificationApps() : [];
      setNotificationAccess(enabled);
      setNotificationSources(sources);
    } catch (refreshError) {
      setError(refreshError instanceof Error ? refreshError.message : 'Could not load notification access settings.');
    } finally {
      setNotificationRefreshing(false);
    }
  };

  useEffect(() => {
    let active = true;
    const loadSettings = async () => {
      try {
        const hasPermission = await hasSmsReadPermission();
        const hasNotificationPermission = await notificationAccessEnabled();
        const sources = Platform.OS === 'android' ? await loadObservedNotificationApps() : [];
        if (active) {
          setPermissionGranted(hasPermission);
          setNotificationAccess(hasNotificationPermission);
          setNotificationSources(sources);
        }
      } catch (loadError) {
        if (active) {
          setError(loadError instanceof Error ? loadError.message : 'Could not load SMS settings.');
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    void loadSettings();
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (Platform.OS !== 'android' || !userId || !monitorSettings) return;
    void configureAutomaticNotificationSync(userId, authorizedApps).catch((syncError: unknown) => {
      setError(syncError instanceof Error ? syncError.message : 'Could not configure automatic notification sync.');
    });
  }, [userId, monitorSettings, authorizedApps]);

  useFocusEffect(useCallback(() => {
    void refreshTransactions();
  }, [refreshTransactions]));

  const addSender = async () => {
    const value = senderInput.trim();
    if (value.length < 2 || value.length > 32) {
      setError('Enter the exact SMS sender ID (2–32 characters).');
      return;
    }
    if (senders.some((sender) => sender.toLowerCase() === value.toLowerCase())) {
      setError('That sender ID is already authorized.');
      return;
    }
    try {
      const saved = await api.saveMonitorSettings({
        authorizedSenders: [...senders, value].slice(0, 20),
        authorizedNotificationApps: authorizedApps,
      });
      setSenderOverrides(saved.authorizedSenders);
      setSenderInput('');
      setError('');
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Could not save this sender ID.');
    }
  };

  const removeSender = async (value: string) => {
    const updated = senders.filter((sender) => sender !== value);
    try {
      const saved = await api.saveMonitorSettings({
        authorizedSenders: updated,
        authorizedNotificationApps: authorizedApps,
      });
      setSenderOverrides(saved.authorizedSenders);
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Could not remove this sender ID.');
    }
  };

  const toggleNotificationApp = async (packageName: string) => {
    if (!user || notificationSaving) return;
    const updated = authorizedApps.includes(packageName)
      ? authorizedApps.filter((app) => app !== packageName)
      : [...authorizedApps, packageName];
    if (updated.length > 20) {
      setError('You can authorize up to 20 payment apps.');
      return;
    }
    setNotificationSaving(true);
    setError('');
    try {
      const saved = await api.saveMonitorSettings({
        authorizedSenders: senders,
        authorizedNotificationApps: updated,
      });
      setSenderOverrides(saved.authorizedSenders);
      setNotificationAppOverrides(saved.authorizedNotificationApps);
      await configureAutomaticNotificationSync(user.id, saved.authorizedNotificationApps);
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Could not update authorized payment apps.');
    } finally {
      setNotificationSaving(false);
    }
  };

  const confirmNotificationAccess = () => {
    Alert.alert(
      'Enable payment notification access?',
      'Android grants access to notifications across apps. Pay Gateway records app names for the picker, then reads only the apps you select. It parses payment metadata on-device and automatically uploads only amount, direction, time, app name and optional reference. Notification text and unrelated notifications are not uploaded.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Open settings',
          onPress: () => {
            void openNotificationSettings().catch((settingsError: unknown) => {
              setError(settingsError instanceof Error ? settingsError.message : 'Could not open notification settings.');
            });
          },
        },
      ],
    );
  };

  const enableNotificationAccess = () => {
    if (Platform.OS !== 'android') {
      setError('Payment notification access is available only in the Android app.');
      return;
    }
    confirmNotificationAccess();
  };

  const syncQueuedNotifications = async () => {
    if (!user) return;
    setNotificationSyncing(true);
    setError('');
    try {
      const pending = await readQueuedNotificationAlerts(user.id, 300);
      if (pending.length === 0) {
        Alert.alert('No queued notifications', 'Selected-app payment alerts sync automatically when the backend is reachable.');
        return;
      }
      const saved = await api.syncNotificationMetadata(pending);
      await acknowledgeQueuedNotificationAlerts(user.id, pending.map((item) => item.id));
      Alert.alert(
        'Queued notifications synced',
        `${saved.insertedCount} new parsed payment alert${saved.insertedCount === 1 ? '' : 's'} sent. SMS or notification matches remain unverified.`,
      );
    } catch (syncError) {
      setError(syncError instanceof Error ? syncError.message : 'Could not sync queued payment notifications.');
    } finally {
      setNotificationSyncing(false);
    }
  };

  const syncPaymentAlerts = async () => {
    setSyncing(true);
    setError('');
    try {
      const granted = permissionGranted || await requestSmsReadPermission();
      if (!granted) {
        setPermissionGranted(false);
        setError('SMS permission was not granted. Install the updated Android build and allow SMS access to sync.');
        return;
      }

      setPermissionGranted(true);
      const incoming = await readAuthorizedPaymentSms(senders);
      const saved = await api.syncSmsMetadata(incoming);
      addAlerts(incoming);
      setLastSync(Date.now());
      if (incoming.length === 0) {
        Alert.alert('No matching payment SMS', 'No payment-style messages were found from the sender IDs you authorized. Message content was not saved.');
      } else {
        Alert.alert('Payment alerts synced', `${saved.insertedCount} new alert${saved.insertedCount === 1 ? '' : 's'} saved to your account. Only parsed payment metadata was uploaded; message text and OTPs were discarded.`);
      }
    } catch (syncError) {
      setError(syncError instanceof Error ? syncError.message : 'Could not read authorized payment SMS.');
    } finally {
      setSyncing(false);
    }
  };

  const confirmSync = () => {
    if (senders.length === 0) {
      setError('Add at least one authorized sender ID before syncing.');
      return;
    }
    Alert.alert(
      'Read authorized payment SMS?',
      'This one-time sync reads only the sender IDs listed below. It uploads parsed amount, direction, date, sender ID, and optional reference to your account. Full message text and OTPs are discarded and never uploaded. SMS alerts remain unverified.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Continue', onPress: () => { void syncPaymentAlerts(); } },
      ],
    );
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <CustomHeader title="Payment alerts" subtitle="SMS sync and selected-app notifications" />
        <View style={styles.permission}>
          <View style={styles.permissionIcon}><Ionicons name="lock-closed-outline" size={18} color={permissionGranted ? colors.success : colors.warning} /></View>
          <View style={styles.permissionCopy}>
            <Text style={styles.permissionTitle}>Android SMS inbox permission</Text>
            <Text style={styles.permissionText}>
              {permissionGranted ? 'Granted. Inbox is read only after you tap Sync.' : 'Not granted. Android will ask only after you confirm a sync.'}
            </Text>
          </View>
          <Text style={[styles.status, permissionGranted && styles.granted]}>{permissionGranted ? 'GRANTED' : 'NOT GRANTED'}</Text>
        </View>

        <View style={styles.disclosure}>
          <Ionicons name="shield-checkmark-outline" size={18} color={colors.primaryLight} />
          <Text style={styles.disclosureText}>No background monitoring. Only authorized sender IDs are read after your confirmation. Parsed payment metadata is saved to your account; raw SMS text and OTPs are never stored or uploaded.</Text>
        </View>

        <Text style={styles.section}>Payment app notifications</Text>
        <Text style={styles.helper}>
          Android notification access is broad. Pay Gateway records app names for the picker, then reads only apps you select. Matching notifications are parsed locally; raw text and unrelated notifications are never uploaded. Parsed payment metadata is automatically sent to your backend when available.
        </Text>
        <View style={styles.notificationPermission}>
          <View style={styles.permissionIcon}>
            <Ionicons name="notifications-outline" size={18} color={notificationAccess ? colors.success : colors.warning} />
          </View>
          <View style={styles.permissionCopy}>
            <Text style={styles.permissionTitle}>Notification access</Text>
            <Text style={styles.permissionText}>
              {notificationAccess
                ? 'Enabled. Only selected payment apps are parsed and synced.'
                : 'Not enabled. Android will ask you to grant access in Settings.'}
            </Text>
          </View>
          <Text style={[styles.status, notificationAccess && styles.granted]}>
            {notificationAccess ? 'ON' : 'OFF'}
          </Text>
        </View>
        <View style={styles.notificationActions}>
          {!notificationAccess ? (
            <CustomButton
              title="Enable notification access"
              icon="settings-outline"
              disabled={Platform.OS !== 'android'}
              onPress={enableNotificationAccess}
            />
          ) : null}
          <Pressable
            onPress={() => { void refreshNotificationSources(); }}
            style={styles.refreshApps}
            accessibilityRole="button"
            disabled={notificationRefreshing || Platform.OS !== 'android'}
          >
            <Ionicons name="refresh-outline" size={18} color={colors.primaryLight} />
            <Text style={styles.refreshAppsText}>
              {notificationRefreshing ? 'Refreshing apps…' : 'Refresh app list'}
            </Text>
          </Pressable>
        </View>
        {notificationSources.length ? (
          <View style={styles.senderList}>
            {notificationSources.map((app) => {
              const isAuthorized = authorizedApps.includes(app.packageName);
              return (
                <Pressable
                  key={app.packageName}
                  onPress={() => { void toggleNotificationApp(app.packageName); }}
                  style={styles.senderRow}
                  disabled={!notificationAccess || notificationSaving}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: isAuthorized, disabled: !notificationAccess || notificationSaving }}
                >
                  <View style={styles.senderIcon}>
                    <Ionicons name="phone-portrait-outline" size={16} color={colors.primaryLight} />
                  </View>
                  <View style={styles.notificationAppCopy}>
                    <Text style={styles.senderText}>{app.appName}</Text>
                    <Text style={styles.packageName}>{app.packageName}</Text>
                  </View>
                  <Ionicons
                    name={isAuthorized ? 'checkbox' : 'square-outline'}
                    size={21}
                    color={isAuthorized ? colors.success : colors.faint}
                  />
                </Pressable>
              );
            })}
          </View>
        ) : (
          <EmptyState
            title={notificationAccess ? 'No notification apps seen yet' : 'Enable access to discover apps'}
            description={notificationAccess
              ? 'Receive a payment notification from Amazon Pay or another UPI app, then tap Refresh app list.'
              : 'Grant Android notification access, then receive a notification from the apps you want to monitor.'}
            icon="notifications-outline"
          />
        )}
        {notificationAccess && authorizedApps.length ? (
          <View style={styles.notificationSyncButton}>
            <CustomButton
              title={notificationSyncing ? 'Syncing queued alerts…' : 'Sync queued notifications'}
              icon="sync-outline"
              variant="secondary"
              disabled={notificationSyncing}
              onPress={() => { void syncQueuedNotifications(); }}
            />
          </View>
        ) : null}
        {Platform.OS !== 'android' ? (
          <Text style={styles.error}>Payment notification access is Android-only. Use an Android development or APK build.</Text>
        ) : null}

        <Text style={styles.section}>Authorized payment senders</Text>
        <Text style={styles.helper}>Add the exact sender ID shown in your bank/UPI SMS details, such as a bank’s alphanumeric header. Other senders are not queried.</Text>
        <View style={styles.addRow}>
          <View style={styles.input}><CustomInput value={senderInput} onChangeText={setSenderInput} placeholder="e.g. VM-HDFCBK" maxLength={32} autoCapitalize="characters" returnKeyType="done" onSubmitEditing={() => { void addSender(); }} /></View>
          <Pressable onPress={() => { void addSender(); }} accessibilityRole="button" style={styles.addButton}>
            <Ionicons name="add" size={23} color="#fff" />
          </Pressable>
        </View>
        {senders.length ? (
          <View style={styles.senderList}>
            {senders.map((sender) => (
              <View style={styles.senderRow} key={sender}>
                <View style={styles.senderIcon}><Ionicons name="business-outline" size={16} color={colors.primaryLight} /></View>
                <Text style={styles.senderText}>{sender}</Text>
                <Pressable onPress={() => { void removeSender(sender); }} hitSlop={8} accessibilityLabel={`Remove ${sender}`}>
                  <Ionicons name="close-circle-outline" size={20} color={colors.muted} />
                </Pressable>
              </View>
            ))}
          </View>
        ) : (
          <EmptyState title="No senders authorized" description="Add a payment sender ID before syncing. The app will not search other messages." icon="business-outline" />
        )}

        {error ? <Text style={styles.error}>{error}</Text> : null}
        <View style={styles.syncButton}>
          <CustomButton
            title={syncing ? 'Checking authorized SMS…' : 'Sync payment SMS'}
            icon="sync-outline"
            disabled={syncing || loading || Platform.OS !== 'android'}
            onPress={confirmSync}
          />
        </View>
        {loading || settingsLoading || syncing ? <LoadingIndicator label={loading || settingsLoading ? 'Loading account and device settings…' : 'Reading authorized senders only…'} /> : null}
        {transactionsLoading ? <LoadingIndicator label="Loading saved payment alerts…" /> : null}
        {transactionsError ? <ApiErrorState message={transactionsError} onRetry={refreshTransactions} /> : null}
        {settingsError ? <Text style={styles.error}>{settingsError} <Text onPress={refreshSettings} style={styles.retry}>Retry</Text></Text> : null}
        {Platform.OS !== 'android' ? <Text style={styles.error}>SMS inbox access is Android-only. Use an Android development or APK build.</Text> : null}
        <Text style={styles.lastSync}>{lastSync ? `Last checked ${new Date(lastSync).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}` : 'No SMS sync performed this session'}</Text>

        <View style={styles.historyHeading}>
          <Text style={styles.section}>Saved payment alerts</Text>
          {alerts.length > 0 ? <Text onPress={() => clearAlerts()} style={styles.clear}>Clear local</Text> : null}
        </View>
        {(savedTransactions?.filter((item) => item.origin === 'sms' || item.origin === 'notification') ?? []).length || alerts.length ? (
          <View style={styles.history}>
          {[...(savedTransactions?.filter((item) => item.origin === 'sms' || item.origin === 'notification') ?? []), ...alerts
              .filter((alert) => !(savedTransactions ?? []).some((item) => item.sourceId === alert.id))
              .map((alert) => toSmsTransaction(alert))]
              .slice(0, 10)
              .map((transaction) => (
              <TransactionCard
                key={transaction.id}
                item={transaction}
                onPress={() => router.push({ pathname: '/transactions/[id]', params: { id: transaction.id } })}
              />
            ))}
          </View>
        ) : (
          <EmptyState title="No payment alerts yet" description="After permission and sender authorization, confirm a manual sync. Alerts will be saved here as unverified." icon="chatbubble-ellipses-outline" />
        )}
        <View style={styles.warning}>
          <Ionicons name="information-circle-outline" size={16} color={colors.warning} />
          <Text style={styles.warningText}>An SMS is not proof of payment. These alerts never increase wallet balance or change verification status.</Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.lg, paddingTop: spacing.md, paddingBottom: 30 },
  permission: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.card, borderRadius: 17, padding: 13, gap: 10, marginBottom: 12 },
  permissionIcon: { width: 35, height: 35, borderRadius: 12, backgroundColor: colors.warningTint, alignItems: 'center', justifyContent: 'center' },
  permissionCopy: { flex: 1 },
  permissionTitle: { color: colors.text, fontSize: 12, fontWeight: '700' },
  permissionText: { color: colors.muted, fontSize: 11, lineHeight: 16, marginTop: 4 },
  status: { color: colors.warning, fontSize: 10, fontWeight: '800', letterSpacing: 0.4 },
  granted: { color: colors.success },
  notificationPermission: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.card, borderRadius: 16, padding: 12, gap: 10, marginBottom: 10 },
  notificationActions: { gap: 8, marginBottom: 10 },
  refreshApps: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, minHeight: 42, borderRadius: 13, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border },
  refreshAppsText: { color: colors.primaryLight, fontSize: 12, fontWeight: '700' },
  notificationAppCopy: { flex: 1 },
  packageName: { color: colors.faint, fontSize: 9, marginTop: 3 },
  notificationSyncButton: { marginTop: 10, marginBottom: 18 },
  disclosure: { flexDirection: 'row', alignItems: 'flex-start', gap: 9, backgroundColor: colors.primaryTint, borderWidth: 1, borderColor: colors.border, borderRadius: 15, padding: 12, marginBottom: 22 },
  disclosureText: { flex: 1, color: colors.muted, fontSize: 11, lineHeight: 17 },
  section: { color: colors.text, fontSize: 15, fontWeight: '700', marginBottom: 8 },
  helper: { color: colors.muted, fontSize: 12, lineHeight: 17, marginBottom: 10 },
  addRow: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  input: { flex: 1 },
  addButton: { width: 48, height: 48, borderRadius: 14, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center', marginBottom: 16 },
  senderList: { backgroundColor: colors.card, borderRadius: 16, paddingHorizontal: 13, marginBottom: 15 },
  senderRow: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 52, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  senderIcon: { width: 30, height: 30, borderRadius: 10, backgroundColor: colors.primaryTint, alignItems: 'center', justifyContent: 'center' },
  senderText: { flex: 1, color: colors.text, fontSize: 13, fontWeight: '600' },
  error: { color: colors.danger, fontSize: 12, lineHeight: 17, marginTop: 9 },
  retry: { color: colors.primaryLight, fontWeight: '700' },
  syncButton: { marginTop: 4 },
  lastSync: { color: colors.faint, fontSize: 11, textAlign: 'center', marginTop: 12, marginBottom: 24 },
  historyHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 9 },
  clear: { color: colors.danger, fontSize: 11, fontWeight: '600' },
  history: { backgroundColor: colors.card, borderRadius: 17, paddingHorizontal: 12 },
  warning: { flexDirection: 'row', gap: 8, marginTop: 18 },
  warningText: { color: colors.muted, fontSize: 11, lineHeight: 16, flex: 1 },
});

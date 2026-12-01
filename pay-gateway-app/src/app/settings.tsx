import { useState } from 'react';
import { Ionicons } from '@expo/vector-icons';
import { Alert, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Redirect, router } from 'expo-router';
import { ApiErrorState, CustomHeader, LoadingIndicator } from '@/components/fintech-ui';
import { colors, spacing } from '@/constants/design';
import { api } from '@/services/api';
import { useApiResource } from '@/hooks/use-api-resource';
import type { UserSettings } from '@/types/payment';
import { useAuth } from '@/hooks/use-auth';

export default function SettingsScreen() {
  const { user, isReady } = useAuth();
  const { data: preferences, setData, loading: preferencesLoading, error: preferencesError, refresh } = useApiResource(api.settings);
  const [savingPreference, setSavingPreference] = useState(false);
  const [preferenceError, setPreferenceError] = useState('');
  const [connecting, setConnecting] = useState(false);
  const [connection, setConnection] = useState('Not tested');
  const paymentAlerts = preferences?.paymentAlerts ?? true;
  const syncAlerts = preferences?.syncAlerts ?? true;

  const savePreference = async (key: keyof UserSettings, value: boolean) => {
    const previous = preferences ?? { paymentAlerts: true, syncAlerts: true };
    const updated = { ...previous, [key]: value };
    setData(updated);
    setPreferenceError('');
    setSavingPreference(true);
    try {
      const saved = await api.saveSettings(updated);
      setData(saved);
    } catch (error) {
      setData(previous);
      setPreferenceError(error instanceof Error ? error.message : 'Could not save your preference.');
    } finally {
      setSavingPreference(false);
    }
  };

  const testConnection = async () => {
    setConnecting(true);
    setConnection('Connecting…');
    try {
      await api.health();
      setConnection('Connected');
      Alert.alert('Connection successful', 'The configured API and database are reachable.');
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unexpected connection error.';
      setConnection('Not connected');
      Alert.alert('API connection failed', message);
    } finally {
      setConnecting(false);
    }
  };

  if (!isReady) return <LoadingIndicator label="Checking your account…" />;
  if (!user) return <Redirect href="/login" />;

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView contentContainerStyle={styles.content}>
        <CustomHeader title="Settings" subtitle="Preferences, connection and privacy" onBack={() => router.back()} />
        <Text style={styles.section}>Appearance</Text>
        <View style={styles.group}>
          <SettingsRow icon="sunny-outline" label="Theme preference" detail="Light · high-contrast palette" trailing={<Text style={styles.active}>ACTIVE</Text>} onPress={() => Alert.alert('Theme preference', 'The demo currently uses the light theme.')} />
        </View>
        <Text style={styles.section}>Notifications</Text>
        <View style={styles.group}>
          <SettingsRow icon="card-outline" label="Payment updates" detail="Detection and verification alerts" trailing={<Switch disabled={savingPreference || preferencesLoading} value={paymentAlerts} onValueChange={(value) => { void savePreference('paymentAlerts', value); }} trackColor={{ false: colors.border, true: '#28648766' }} thumbColor={paymentAlerts ? colors.primaryLight : '#B7C2D1'} />} />
          <SettingsRow icon="sync-outline" label="Sync updates" detail="Server synchronization status" trailing={<Switch disabled={savingPreference || preferencesLoading} value={syncAlerts} onValueChange={(value) => { void savePreference('syncAlerts', value); }} trackColor={{ false: colors.border, true: '#28648766' }} thumbColor={syncAlerts ? colors.primaryLight : '#B7C2D1'} />} />
        </View>
        {preferencesLoading ? <LoadingIndicator label="Loading preferences…" /> : null}
        {preferencesError ? <ApiErrorState message={preferencesError} onRetry={refresh} /> : null}
        {preferenceError ? <Text style={styles.preferenceError}>{preferenceError}</Text> : null}
        <Text style={styles.section}>Backend</Text>
        <View style={styles.apiCard}>
          <View style={styles.apiTop}>
            <View style={styles.apiIcon}><Ionicons name="server-outline" size={18} color={colors.primaryLight} /></View>
            <View style={styles.apiCopy}><Text style={styles.apiTitle}>API connection</Text><Text style={styles.apiStatus}>{connection}</Text></View>
            <View style={[styles.connectionDot, connection === 'Connected' ? styles.connected : null]} />
          </View>
          <Text style={styles.apiEndpoint}>EXPO_PUBLIC_API_URL</Text>
          <Text style={styles.apiDetail}>The dashboard and account data load from this backend. Physical Android devices must use the computer’s LAN IP.</Text>
          <Pressable onPress={testConnection} disabled={connecting} style={styles.testButton}>
            {connecting ? <LoadingIndicator label="Checking API…" /> : <Text style={styles.testText}>Test connection</Text>}
          </Pressable>
        </View>
        <Text style={styles.section}>Privacy</Text>
        <View style={styles.group}>
          <SettingsRow icon="chatbubble-ellipses-outline" label="SMS monitoring" detail="Explicit consent required · no silent reading" onPress={() => router.push('/(tabs)/monitor')} />
          <SettingsRow icon="eye-off-outline" label="Data and privacy" detail="Raw SMS text and OTPs are never uploaded" onPress={() => Alert.alert('Privacy', 'Only after you manually confirm sync, parsed amount, direction, date, sender ID, and optional reference are sent to your account. Raw SMS text and OTPs are not stored or uploaded. SMS alerts are not proof of payment.')} />
        </View>
        <View style={styles.about}>
          <Text style={styles.aboutTitle}>Pay Gateway</Text>
          <Text style={styles.aboutText}>Version 1.0.0 · Account data synced to backend</Text>
          <Text style={styles.aboutText}>Smart Payment Monitoring</Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

function SettingsRow({ icon, label, detail, trailing, onPress }: { icon: keyof typeof Ionicons.glyphMap; label: string; detail: string; trailing?: React.ReactNode; onPress?: () => void }) {
  return (
    <Pressable onPress={onPress} style={styles.row}>
      <View style={styles.rowIcon}><Ionicons name={icon} size={17} color={colors.primaryLight} /></View>
      <View style={styles.rowCopy}><Text style={styles.rowTitle}>{label}</Text><Text style={styles.rowDetail}>{detail}</Text></View>
      {trailing ?? <Ionicons name="chevron-forward" size={15} color={colors.faint} />}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.lg, paddingTop: spacing.md, paddingBottom: 30 },
  section: { color: colors.text, fontSize: 14, fontWeight: '700', marginBottom: 9, marginTop: 8 },
  group: { backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, borderRadius: 16, paddingHorizontal: 12, marginBottom: 18 },
  row: { minHeight: 63, flexDirection: 'row', alignItems: 'center', gap: 10, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  rowIcon: { width: 34, height: 34, borderRadius: 11, backgroundColor: colors.primaryTint, alignItems: 'center', justifyContent: 'center' },
  rowCopy: { flex: 1 },
  rowTitle: { color: colors.text, fontSize: 13, fontWeight: '600' },
  rowDetail: { color: colors.muted, fontSize: 11, marginTop: 4 },
  active: { color: colors.success, fontSize: 10, fontWeight: '800', letterSpacing: 0.4 },
  apiCard: { backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, borderRadius: 16, padding: 14, marginBottom: 17 },
  apiTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  apiIcon: { width: 36, height: 36, borderRadius: 12, backgroundColor: colors.primaryTint, alignItems: 'center', justifyContent: 'center' },
  apiCopy: { flex: 1 },
  apiTitle: { color: colors.text, fontSize: 12, fontWeight: '700' },
  apiStatus: { color: colors.muted, fontSize: 10, marginTop: 4 },
  connectionDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.warning },
  connected: { backgroundColor: colors.success },
  apiEndpoint: { color: colors.primaryLight, fontSize: 10, fontWeight: '700', marginTop: 14 },
  apiDetail: { color: colors.muted, fontSize: 11, lineHeight: 16, marginTop: 5 },
  testButton: { borderWidth: 1, borderColor: colors.border, borderRadius: 12, height: 40, justifyContent: 'center', alignItems: 'center', marginTop: 12 },
  testText: { color: colors.text, fontSize: 11, fontWeight: '600' },
  preferenceError: { color: colors.danger, fontSize: 12, marginTop: -10, marginBottom: 16 },
  retry: { color: colors.primaryLight, fontWeight: '700' },
  about: { alignItems: 'center', paddingVertical: 8 },
  aboutTitle: { color: colors.text, fontSize: 13, fontWeight: '700' },
  aboutText: { color: colors.faint, fontSize: 10, marginTop: 5 },
});

import { useState } from 'react';
import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import { Alert, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Redirect, router } from 'expo-router';
import appConfig from '../../app.json';
import { ApiErrorState, CustomHeader, LoadingIndicator } from '@/components/fintech-ui';
import { colors, spacing } from '@/constants/design';
import { api, getApiBaseUrl } from '@/services/api';
import { useApiResource } from '@/hooks/use-api-resource';
import { useAuth } from '@/hooks/use-auth';

export default function SettingsScreen() {
  const { user, isReady } = useAuth();
  const { data: preferences, setData, loading: preferencesLoading, error: preferencesError, refresh } = useApiResource(api.settings);
  const {
    data: integration,
    loading: integrationLoading,
    error: integrationError,
    refresh: refreshIntegration,
  } = useApiResource(api.integration);
  const [savingPreference, setSavingPreference] = useState(false);
  const [preferenceError, setPreferenceError] = useState('');
  const [connecting, setConnecting] = useState(false);
  const [connection, setConnection] = useState('Not tested');
  const [generatedMerchantApiKey, setGeneratedMerchantApiKey] = useState('');
  const [generatingMerchantApiKey, setGeneratingMerchantApiKey] = useState(false);
  const [merchantVpaDraft, setMerchantVpaDraft] = useState<string | null>(null);
  const [merchantNameDraft, setMerchantNameDraft] = useState<string | null>(null);
  const paymentAlerts = preferences?.paymentAlerts ?? true;
  const syncAlerts = preferences?.syncAlerts ?? true;
  const websiteOrderAutoApproval = preferences?.websiteOrderAutoApproval ?? false;
  const websiteOrderManualApproval = preferences?.websiteOrderManualApproval ?? true;

  const merchantVpa = merchantVpaDraft ?? preferences?.upiMerchantVpa ?? '';
  const merchantName = merchantNameDraft ?? preferences?.upiMerchantName ?? '';

  const copyText = async (label: string, value: string) => {
    if (!value) {
      Alert.alert(label, 'This value is not configured in the backend.');
      return;
    }
    await Clipboard.setStringAsync(value);
    Alert.alert('Copied', `${label} copied to clipboard.`);
  };

  let apiBaseUrl = '';
  try {
    apiBaseUrl = getApiBaseUrl();
  } catch {
    apiBaseUrl = '';
  }

  const websiteEnvTemplate = [
    `PAY_GATEWAY_URL=${apiBaseUrl}`,
    `PAY_GATEWAY_API_KEY=${generatedMerchantApiKey}`,
  ].join('\n');

  const generateMerchantApiKey = async () => {
    setGeneratingMerchantApiKey(true);
    try {
      const result = await api.generateMerchantApiKey();
      setGeneratedMerchantApiKey(result.merchantApiKey);
      void refreshIntegration();
      Alert.alert(
        'API key generated',
        'Copy the key now and save it in your website server environment. The backend does not store the plaintext key; if you lose it, generate a replacement.',
      );
    } catch (error) {
      Alert.alert(
        'Could not generate API key',
        error instanceof Error ? error.message : 'Unexpected error while generating the API key.',
      );
    } finally {
      setGeneratingMerchantApiKey(false);
    }
  };

  const confirmMerchantApiKeyGeneration = () => {
    Alert.alert(
      integration?.configured ? 'Replace merchant API key?' : 'Generate merchant API key?',
      integration?.configured
        ? 'The new app-generated key replaces the previous app-generated key immediately. Any legacy key configured through backend environment variables remains valid.'
        : 'The key is shown only once. Copy it and store it on your website server, never in browser code.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: integration?.configured ? 'Replace key' : 'Generate key', onPress: () => { void generateMerchantApiKey(); } },
      ],
    );
  };

  const savePreference = async (
    key: 'paymentAlerts' | 'syncAlerts' | 'websiteOrderAutoApproval' | 'websiteOrderManualApproval',
    value: boolean,
  ) => {
    const previous = preferences ?? {
      paymentAlerts: true,
      syncAlerts: true,
      websiteOrderAutoApproval: false,
      websiteOrderManualApproval: true,
      upiMerchantVpa: '',
      upiMerchantName: '',
    };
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

  const saveMerchantSettings = async () => {
    setPreferenceError('');
    setSavingPreference(true);
    try {
      const saved = await api.saveSettings({
        upiMerchantVpa: merchantVpa.trim(),
        upiMerchantName: merchantName.trim(),
      });
      setData((current) => ({ ...current, ...saved }));
      setMerchantVpaDraft(merchantVpa.trim());
      setMerchantNameDraft(merchantName.trim());
    } catch (error) {
      setPreferenceError(error instanceof Error ? error.message : 'Could not save merchant details.');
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
        <Text style={styles.section}>Website integration</Text>
        <View style={styles.integrationCard}>
          {integrationLoading ? <LoadingIndicator label="Loading integration values…" /> : null}
          {integrationError ? <ApiErrorState message={integrationError} onRetry={refreshIntegration} /> : null}
          {integration?.configured ? (
            <View style={styles.integrationConfigured}>
              <View style={styles.integrationBadges}>
                <View style={styles.integrationBadge}>
                  <Ionicons name="checkmark-circle" size={14} color={colors.success} />
                  <Text style={styles.integrationBadgeText}>Merchant API key active</Text>
                </View>
                {integration.websiteConnected ? (
                  <View style={[styles.integrationBadge, styles.websiteConnectedBadge]}>
                    <Ionicons name="globe-outline" size={14} color={colors.success} />
                    <Text style={styles.integrationBadgeText}>Website connected</Text>
                  </View>
                ) : (
                  <View style={[styles.integrationBadge, styles.websiteDisconnectedBadge]}>
                    <Ionicons name="globe-outline" size={14} color={colors.warning} />
                    <Text style={styles.websiteDisconnectedText}>Website not connected</Text>
                  </View>
                )}
              </View>
              {integration.websiteConnected && integration.lastWebsiteConnection ? (
                <Text style={styles.integrationKeyHint}>
                  Last website API request: {new Date(integration.lastWebsiteConnection).toLocaleString()}
                </Text>
              ) : null}
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Refresh website connection status"
                onPress={() => { void refreshIntegration(); }}
                style={styles.refreshIntegrationButton}
              >
                <Ionicons name="refresh-outline" size={13} color={colors.primaryLight} />
                <Text style={styles.refreshIntegrationText}>Refresh connection status</Text>
              </Pressable>
            </View>
          ) : (
            <View style={styles.integrationConfigured}>
              <View style={[styles.integrationBadge, styles.websiteDisconnectedBadge]}>
                <Ionicons name="globe-outline" size={14} color={colors.warning} />
                <Text style={styles.websiteDisconnectedText}>Website not connected</Text>
              </View>
              <Text style={styles.integrationWarning}>
                No merchant API key is active for this account yet. Generate one below to connect your website.
              </Text>
            </View>
          )}
          {integration && !integration.websiteConnected ? (
            <Text style={styles.integrationKeyHint}>
              {integration.configured
                ? 'Add the server values below to your website backend, then make a request using the Merchant API key.'
                : 'Generate a key, add the server values to your website backend, then make a request to complete the connection.'}
            </Text>
          ) : null}
          <CopyRow
            label="Gateway API URL"
            value={apiBaseUrl}
            onCopy={() => { void copyText('Gateway API URL', apiBaseUrl); }}
          />
          <CopyRow
            label="Merchant API key"
            value={generatedMerchantApiKey}
            secret
            onCopy={() => { void copyText('Merchant API key', generatedMerchantApiKey); }}
          />
          {integration?.configured && !generatedMerchantApiKey ? (
            <Text style={styles.integrationKeyHint}>
              An existing key is active but cannot be revealed. Generate a new key here if you need to copy it.
            </Text>
          ) : null}
          <CopyRow
            label="Merchant user ID"
            value={integration?.merchantUserId ?? user?.id ?? ''}
            onCopy={() => { void copyText('Merchant user ID', integration?.merchantUserId ?? user?.id ?? ''); }}
          />
          <CopyRow
            label="Create order endpoint"
            value={integration?.merchantOrderEndpoint ?? '/api/merchant/orders'}
            onCopy={() => { void copyText('Create order endpoint', integration?.merchantOrderEndpoint ?? '/api/merchant/orders'); }}
          />
          <CopyRow
            label="Checkout status endpoint"
            value={integration?.checkoutEndpoint ?? '/api/checkout/orders'}
            onCopy={() => { void copyText('Checkout status endpoint', integration?.checkoutEndpoint ?? '/api/checkout/orders'); }}
          />
          <Text style={styles.securityWarning}>
            The API key is shown only after generation and is stored as a hash by the backend. Copy it to the website server environment, never browser JavaScript or source control. The user ID is this signed-in Gateway account.
          </Text>
          <Pressable
            accessibilityRole="button"
            disabled={generatingMerchantApiKey || integrationLoading || Boolean(integrationError)}
            onPress={confirmMerchantApiKeyGeneration}
            style={[
              styles.copyEnvButton,
              (generatingMerchantApiKey || integrationLoading || Boolean(integrationError)) && styles.saveButtonDisabled,
            ]}
          >
            <Ionicons name="key-outline" size={15} color={colors.card} />
            <Text style={styles.copyEnvText}>
              {integrationLoading
                ? 'Checking website status…'
                : integrationError
                  ? 'Retry status to connect'
                  : generatingMerchantApiKey
                ? 'Generating…'
                : integration?.configured
                  ? integration.websiteConnected || generatedMerchantApiKey
                    ? 'Generate / rotate API key'
                    : 'Generate key to connect website'
                  : 'Connect website'}
            </Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            disabled={!generatedMerchantApiKey}
            onPress={() => { void copyText('Website server environment', websiteEnvTemplate); }}
            style={[styles.copyEnvButton, !generatedMerchantApiKey && styles.saveButtonDisabled]}
          >
            <Ionicons name="copy-outline" size={15} color={colors.card} />
            <Text style={styles.copyEnvText}>
              {integration && !integration.websiteConnected
                ? 'Copy details to connect website'
                : 'Copy server .env values'}
            </Text>
          </Pressable>
        </View>
        <Text style={styles.section}>Website payment approval</Text>
        <View style={styles.group}>
          <SettingsRow
            icon="flash-outline"
            label="Automatic approval"
            detail="Auto-accept website orders matched by an incoming payment alert"
            trailing={(
              <Switch
                disabled={savingPreference || preferencesLoading}
                value={websiteOrderAutoApproval}
                onValueChange={(value) => { void savePreference('websiteOrderAutoApproval', value); }}
                trackColor={{ false: colors.border, true: '#28648766' }}
                thumbColor={websiteOrderAutoApproval ? colors.primaryLight : '#B7C2D1'}
              />
            )}
          />
          <SettingsRow
            icon="checkmark-circle-outline"
            label="Manual approval"
            detail="Allow confirmation after you verify the credit in your bank/UPI app"
            trailing={(
              <Switch
                disabled={savingPreference || preferencesLoading}
                value={websiteOrderManualApproval}
                onValueChange={(value) => { void savePreference('websiteOrderManualApproval', value); }}
                trackColor={{ false: colors.border, true: '#28648766' }}
                thumbColor={websiteOrderManualApproval ? colors.primaryLight : '#B7C2D1'}
              />
            )}
          />
          <Text style={styles.warning}>
            Alert-based automatic approval is not bank verification and may be spoofed. Keep it off for real payments. If both options are off, matched orders will remain unapproved.
          </Text>
        </View>
        <Text style={styles.section}>Merchant UPI details</Text>
        <View style={styles.merchantCard}>
          <Text style={styles.inputLabel}>UPI merchant VPA</Text>
          <TextInput
            accessibilityLabel="UPI merchant VPA"
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="email-address"
            onChangeText={setMerchantVpaDraft}
            placeholder="example@bank"
            placeholderTextColor={colors.faint}
            style={styles.input}
            value={merchantVpa}
          />
          <Text style={styles.inputLabel}>Merchant name</Text>
          <TextInput
            accessibilityLabel="UPI merchant name"
            autoCapitalize="words"
            onChangeText={setMerchantNameDraft}
            placeholder="Your store name"
            placeholderTextColor={colors.faint}
            style={styles.input}
            value={merchantName}
          />
          <Text style={styles.inputHint}>These details are used in newly created app and website payment QR codes.</Text>
          <Pressable
            accessibilityRole="button"
            disabled={savingPreference || preferencesLoading}
            onPress={() => { void saveMerchantSettings(); }}
            style={[styles.saveButton, (savingPreference || preferencesLoading) && styles.saveButtonDisabled]}
          >
            <Text style={styles.saveButtonText}>{savingPreference ? 'Saving…' : 'Save merchant details'}</Text>
          </Pressable>
        </View>
        <Text style={styles.section}>Privacy</Text>
        <View style={styles.group}>
          <SettingsRow icon="chatbubble-ellipses-outline" label="SMS monitoring" detail="Explicit consent required · no silent reading" onPress={() => router.push('/(tabs)/monitor')} />
          <SettingsRow icon="eye-off-outline" label="Data and privacy" detail="Raw SMS text and OTPs are never uploaded" onPress={() => Alert.alert('Privacy', 'Only after you manually confirm sync, parsed amount, direction, date, sender ID, and optional reference are sent to your account. Raw SMS text and OTPs are not stored or uploaded. SMS alerts are not proof of payment.')} />
        </View>
        <View style={styles.about}>
          <Text style={styles.aboutTitle}>Pay Gateway</Text>
          <Text style={styles.aboutText}>Version {appConfig.expo.version} · Account data synced to backend</Text>
          <Text style={styles.aboutText}>Smart Payment Monitoring</Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

function CopyRow({
  label,
  value,
  secret = false,
  onCopy,
}: {
  label: string;
  value: string;
  secret?: boolean;
  onCopy: () => void;
}) {
  const displayValue = !value
    ? 'Not configured'
    : secret
      ? `${value.slice(0, 8)}${'•'.repeat(Math.min(24, Math.max(8, value.length - 8)))}`
      : value;

  return (
    <View style={styles.copyRow}>
      <View style={styles.copyRowText}>
        <Text style={styles.copyRowLabel}>{label}</Text>
        <Text selectable style={styles.copyRowValue} numberOfLines={1}>{displayValue}</Text>
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Copy ${label}`}
        disabled={!value}
        onPress={onCopy}
        style={[styles.copyButton, !value && styles.copyButtonDisabled]}
      >
        <Ionicons name="copy-outline" size={16} color={colors.primaryLight} />
      </Pressable>
    </View>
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
  integrationCard: { backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, borderRadius: 16, padding: 14, marginBottom: 17 },
  integrationConfigured: { marginBottom: 4 },
  integrationBadges: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  integrationBadge: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: colors.primaryTint, borderRadius: 10, paddingHorizontal: 8, paddingVertical: 5, marginBottom: 6 },
  integrationBadgeText: { color: colors.success, fontSize: 10, fontWeight: '800' },
  websiteConnectedBadge: { backgroundColor: '#E8F6EF' },
  websiteDisconnectedBadge: { backgroundColor: '#FFF4DF' },
  websiteDisconnectedText: { color: colors.warning, fontSize: 10, fontWeight: '800' },
  refreshIntegrationButton: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 5, paddingVertical: 6 },
  refreshIntegrationText: { color: colors.primaryLight, fontSize: 10, fontWeight: '700' },
  integrationWarning: { color: colors.warning, fontSize: 11, lineHeight: 16, marginBottom: 8 },
  integrationKeyHint: { color: colors.muted, fontSize: 10, lineHeight: 15, marginBottom: 8 },
  copyRow: { minHeight: 58, flexDirection: 'row', alignItems: 'center', borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  copyRowText: { flex: 1, paddingRight: 10 },
  copyRowLabel: { color: colors.text, fontSize: 11, fontWeight: '700' },
  copyRowValue: { color: colors.muted, fontSize: 10, marginTop: 4 },
  copyButton: { width: 38, height: 38, borderRadius: 11, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
  copyButtonDisabled: { opacity: 0.45 },
  securityWarning: { color: colors.warning, fontSize: 10, lineHeight: 15, marginTop: 8 },
  copyEnvButton: { height: 42, borderRadius: 11, backgroundColor: colors.primaryLight, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 7, marginTop: 12 },
  copyEnvText: { color: colors.card, fontSize: 12, fontWeight: '700' },
  preferenceError: { color: colors.danger, fontSize: 12, marginTop: -10, marginBottom: 16 },
  warning: { color: colors.warning, fontSize: 11, lineHeight: 16, paddingTop: 10, paddingBottom: 12 },
  merchantCard: { backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, borderRadius: 16, padding: 14, marginBottom: 17 },
  inputLabel: { color: colors.text, fontSize: 11, fontWeight: '700', marginBottom: 6, marginTop: 4 },
  input: { minHeight: 44, borderWidth: 1, borderColor: colors.border, borderRadius: 11, paddingHorizontal: 12, color: colors.text, fontSize: 13, marginBottom: 12 },
  inputHint: { color: colors.muted, fontSize: 10, lineHeight: 15 },
  saveButton: { height: 42, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primaryLight, marginTop: 12 },
  saveButtonDisabled: { opacity: 0.6 },
  saveButtonText: { color: colors.card, fontSize: 12, fontWeight: '700' },
  retry: { color: colors.primaryLight, fontWeight: '700' },
  about: { alignItems: 'center', paddingVertical: 8 },
  aboutTitle: { color: colors.text, fontSize: 13, fontWeight: '700' },
  aboutText: { color: colors.faint, fontSize: 10, marginTop: 5 },
});

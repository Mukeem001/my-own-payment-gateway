import { DefaultTheme, ThemeProvider, Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  AppState,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import * as Application from 'expo-application';
import * as Device from 'expo-device';
import * as FileSystem from 'expo-file-system/legacy';
import * as IntentLauncher from 'expo-intent-launcher';
import appConfig from '../../app.json';
import { colors } from '@/constants/design';
import { SmsPaymentsProvider } from '@/hooks/use-sms-payments';
import { AuthProvider, useAuth } from '@/hooks/use-auth';
import { api } from '@/services/api';
import type { AppUpdateRelease } from '@/types/payment';
import {
  clearAutomaticNotificationSync,
  configureAutomaticNotificationSync,
} from '@/services/notification-monitor';

const UPDATE_CHECK_INTERVAL_MS = 6 * 60 * 60 * 1000;
const GRANT_READ_URI_PERMISSION = 1;

function isNewerVersion(candidate: string, current: string) {
  const candidateParts = candidate.split('.').map(Number);
  const currentParts = current.split('.').map(Number);
  if (
    candidateParts.length !== 3 ||
    currentParts.length !== 3 ||
    [...candidateParts, ...currentParts].some((part) => !Number.isInteger(part) || part < 0)
  ) {
    return false;
  }

  for (let index = 0; index < 3; index += 1) {
    if (candidateParts[index] !== currentParts[index]) {
      return candidateParts[index] > currentParts[index];
    }
  }
  return false;
}

function getDeviceApkUrl(release: AppUpdateRelease) {
  const architectures = Device.supportedCpuArchitectures ?? [];
  if (architectures.includes('arm64-v8a') && release.arm64ApkUrl) return release.arm64ApkUrl;
  if (architectures.includes('armeabi-v7a') && release.armv7ApkUrl) return release.armv7ApkUrl;
  if (architectures.includes('arm64-v8a') && release.armv7ApkUrl) return release.armv7ApkUrl;
  return null;
}

function AppUpdatePrompt() {
  const [release, setRelease] = useState<AppUpdateRelease | null>(null);
  const [downloadUrl, setDownloadUrl] = useState<string | null>(null);
  const [downloading, setDownloading] = useState(false);
  const [downloadProgress, setDownloadProgress] = useState<number | null>(0);
  const [downloadError, setDownloadError] = useState('');
  const lastCheckAt = useRef(0);
  const checking = useRef(false);
  const dismissedVersion = useRef<string | null>(null);
  const installAttempted = useRef(false);
  const updateActionInProgress = useRef(false);

  useEffect(() => {
    let active = true;

    const checkForUpdate = async (force = false) => {
      if (
        Platform.OS !== 'android' ||
        !active ||
        checking.current ||
        (!force && Date.now() - lastCheckAt.current < UPDATE_CHECK_INTERVAL_MS)
      ) {
        return;
      }

      checking.current = true;
      lastCheckAt.current = Date.now();
      try {
        const latestRelease = await api.latestAppRelease();
        const installedVersion = Application.nativeApplicationVersion ?? appConfig.expo.version;
        if (!active || !latestRelease || !isNewerVersion(latestRelease.version, installedVersion)) return;

        const url = getDeviceApkUrl(latestRelease);
        if (!url) {
          console.warn(`No supported APK is attached to Pay Gateway ${latestRelease.version}.`);
          return;
        }

        if (dismissedVersion.current === latestRelease.version) return;
        if (active) {
          setRelease(latestRelease);
          setDownloadUrl(url);
        }
      } catch (error) {
        lastCheckAt.current = 0;
        console.warn('Unable to check for Pay Gateway updates.', error);
      } finally {
        checking.current = false;
      }
    };

    void checkForUpdate();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        const force = dismissedVersion.current !== null || installAttempted.current;
        dismissedVersion.current = null;
        installAttempted.current = false;
        void checkForUpdate(force);
      }
    });

    return () => {
      active = false;
      subscription.remove();
    };
  }, []);

  const deferUpdate = () => {
    if (release) dismissedVersion.current = release.version;
    setRelease(null);
    setDownloadError('');
  };

  const downloadAndInstall = async () => {
    if (!release || !downloadUrl || updateActionInProgress.current) return;
    updateActionInProgress.current = true;
    setDownloading(true);
    setDownloadProgress(0);
    setDownloadError('');

    try {
      if (!FileSystem.cacheDirectory) {
        throw new Error('The app download folder is unavailable.');
      }

      const apkUri = `${FileSystem.cacheDirectory}pay-gateway-${release.version}.apk`;
      await FileSystem.deleteAsync(apkUri, { idempotent: true });
      const download = FileSystem.createDownloadResumable(
        downloadUrl,
        apkUri,
        {},
        ({ totalBytesWritten, totalBytesExpectedToWrite }) => {
          setDownloadProgress(
            totalBytesExpectedToWrite > 0
              ? Math.min(100, Math.round((totalBytesWritten / totalBytesExpectedToWrite) * 100))
              : null,
          );
        },
      );
      const result = await download.downloadAsync();
      if (!result || result.status < 200 || result.status >= 300) {
        throw new Error('The APK download did not complete. Check your connection and try again.');
      }

      const contentUri = await FileSystem.getContentUriAsync(result.uri);
      installAttempted.current = true;
      await IntentLauncher.startActivityAsync('android.intent.action.VIEW', {
        data: contentUri,
        flags: GRANT_READ_URI_PERMISSION,
        type: 'application/vnd.android.package-archive',
      });
    } catch (error) {
      setDownloadError(error instanceof Error ? error.message : 'Could not download or open the app installer.');
    } finally {
      updateActionInProgress.current = false;
      setDownloading(false);
    }
  };

  return (
    <Modal
      animationType="fade"
      transparent
      visible={Boolean(release)}
      onRequestClose={() => {
        if (!downloading) deferUpdate();
      }}
    >
      <View style={updateStyles.overlay}>
        <View style={updateStyles.card}>
          <Text style={updateStyles.title}>New version available</Text>
          <Text style={updateStyles.version}>Pay Gateway {release?.version}</Text>
          <Text style={updateStyles.notes}>
            {release?.notes || 'This update includes improvements and fixes.'}
          </Text>
          {downloading ? (
            <View style={updateStyles.progressSection}>
              <ActivityIndicator color={colors.primaryLight} />
              <Text style={updateStyles.progressLabel}>
                {downloadProgress === null ? 'Downloading update…' : `Downloading update… ${downloadProgress}%`}
              </Text>
              <View style={updateStyles.progressTrack}>
                <View style={[updateStyles.progressFill, { width: `${downloadProgress ?? 5}%` }]} />
              </View>
            </View>
          ) : null}
          {downloadError ? <Text style={updateStyles.error}>{downloadError}</Text> : null}
          <Text style={updateStyles.installNote}>
            Android will open its installer. You may need to allow installs from Pay Gateway and confirm the update. Choosing Later will remind you the next time you open the app.
          </Text>
          <View style={updateStyles.actions}>
            <Pressable
              accessibilityRole="button"
              disabled={downloading}
              onPress={deferUpdate}
              style={[updateStyles.button, updateStyles.laterButton, downloading && updateStyles.disabled]}
            >
              <Text style={updateStyles.laterText}>Later</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              disabled={downloading || !downloadUrl}
              onPress={() => { void downloadAndInstall(); }}
              style={[updateStyles.button, updateStyles.updateButton, (downloading || !downloadUrl) && updateStyles.disabled]}
            >
              <Text style={updateStyles.updateText}>{downloadError ? 'Retry' : 'Update now'}</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const updateStyles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'center', padding: 22, backgroundColor: '#0A1824AA' },
  card: { backgroundColor: colors.card, borderRadius: 18, padding: 20 },
  title: { color: colors.text, fontSize: 19, fontWeight: '800' },
  version: { color: colors.primaryLight, fontSize: 14, fontWeight: '700', marginTop: 7 },
  notes: { color: colors.muted, fontSize: 13, lineHeight: 19, marginTop: 12, maxHeight: 140 },
  progressSection: { alignItems: 'center', marginTop: 16 },
  progressLabel: { color: colors.muted, fontSize: 12, marginTop: 7 },
  progressTrack: { width: '100%', height: 7, borderRadius: 4, backgroundColor: colors.border, marginTop: 10, overflow: 'hidden' },
  progressFill: { height: '100%', borderRadius: 4, backgroundColor: colors.primaryLight },
  error: { color: colors.danger, fontSize: 12, lineHeight: 17, marginTop: 12 },
  installNote: { color: colors.faint, fontSize: 11, lineHeight: 16, marginTop: 14 },
  actions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10, marginTop: 20 },
  button: { minHeight: 42, borderRadius: 11, paddingHorizontal: 15, justifyContent: 'center', alignItems: 'center' },
  laterButton: { backgroundColor: colors.cardRaised, borderWidth: 1, borderColor: colors.border },
  laterText: { color: colors.text, fontSize: 12, fontWeight: '700' },
  updateButton: { backgroundColor: colors.primaryLight },
  updateText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
  disabled: { opacity: 0.55 },
});

function NotificationSyncBridge() {
  const { user, isReady } = useAuth();

  useEffect(() => {
    if (Platform.OS !== 'android' || !isReady) return;
    let active = true;
    if (!user) {
      void clearAutomaticNotificationSync().catch((error: unknown) => {
        console.error('Unable to disable background payment notification sync.', error);
      });
      return () => { active = false; };
    }

    const configure = async (clearPrevious: boolean) => {
      try {
        if (clearPrevious) await clearAutomaticNotificationSync();
        const settings = await api.monitorSettings();
        if (active) {
          await configureAutomaticNotificationSync(user.id, settings.authorizedNotificationApps);
        }
      } catch (error) {
        if (active) console.error('Unable to configure background payment notification sync.', error);
      }
    };
    void configure(true);
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void configure(false);
    });
    return () => {
      active = false;
      subscription.remove();
    };
  }, [isReady, user]);

  return null;
}

const appTheme = {
  ...DefaultTheme,
  colors: {
    ...DefaultTheme.colors,
    background: colors.background,
    card: colors.surface,
    text: colors.text,
    border: colors.border,
    primary: colors.primary,
  },
};

export default function RootLayout() {
  return (
    <AuthProvider>
      <NotificationSyncBridge />
      <AppUpdatePrompt />
      <SmsPaymentsProvider>
        <ThemeProvider value={appTheme}>
          <StatusBar style="dark" />
          <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }}>
            <Stack.Screen name="(tabs)" />
            <Stack.Screen name="splash" />
            <Stack.Screen name="onboarding" />
            <Stack.Screen name="login" />
            <Stack.Screen name="register" />
            <Stack.Screen name="forgot-password" />
            <Stack.Screen name="notifications" />
            <Stack.Screen name="settings" />
            <Stack.Screen name="profile-edit" />
            <Stack.Screen name="payment-orders" />
            <Stack.Screen name="website-orders" />
          </Stack>
        </ThemeProvider>
      </SmsPaymentsProvider>
    </AuthProvider>
  );
}

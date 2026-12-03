import { useEffect } from 'react';
import Constants from 'expo-constants';
import { router } from 'expo-router';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '@/constants/design';
import { useAuth } from '@/hooks/use-auth';

export default function SplashScreen() {
  const { isReady, user } = useAuth();
  const appVersion = Constants.expoConfig?.version ?? '1.0.0';

  useEffect(() => {
    if (!isReady) return;
    const timer = setTimeout(() => router.replace(user ? '/(tabs)' : '/onboarding'), 1400);
    return () => clearTimeout(timer);
  }, [isReady, user]);

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.center}>
        <View style={styles.logo}><Ionicons name="pulse" size={35} color="#fff" /></View>
        <Text style={styles.name}>Pay Gateway</Text>
        <Text style={styles.tagline}>Smart Payment Monitoring</Text>
        <View style={styles.loading}><ActivityIndicator color={colors.primaryLight} /><Text style={styles.loadingText}>Preparing your workspace</Text></View>
      </View>
      <View style={styles.footer}>
        <Text style={styles.versionLabel}>Version {appVersion}</Text>
        <Text style={styles.brandLine}>PAYMENTS, WITH CLARITY</Text>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background, justifyContent: 'center', alignItems: 'center' },
  center: { alignItems: 'center', marginTop: -30 },
  logo: { width: 82, height: 82, borderRadius: 24, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
  name: { color: colors.text, fontSize: 28, fontWeight: '800', letterSpacing: -0.8, marginTop: 22 },
  tagline: { color: colors.muted, fontSize: 13, marginTop: 7 },
  loading: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 54 },
  loadingText: { color: colors.muted, fontSize: 12 },
  footer: { position: 'absolute', bottom: 24, alignItems: 'center', gap: 5 },
  versionLabel: { color: colors.muted, fontSize: 11, fontWeight: '600' },
  brandLine: { color: colors.faint, fontSize: 9, letterSpacing: 1.4 },
});

import { useEffect } from 'react';
import { router } from 'expo-router';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '@/constants/design';
import { useAuth } from '@/hooks/use-auth';

export default function SplashScreen() {
  const { isReady, user } = useAuth();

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
      <Text style={styles.version}>PAYMENTS, WITH CLARITY</Text>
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
  version: { position: 'absolute', bottom: 30, color: colors.faint, fontSize: 10, letterSpacing: 1.4 },
});

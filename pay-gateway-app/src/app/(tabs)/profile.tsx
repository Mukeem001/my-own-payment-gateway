import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as Application from 'expo-application';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import appConfig from '../../../app.json';
import { CustomHeader } from '@/components/fintech-ui';
import { colors, spacing } from '@/constants/design';
import { useAuth } from '@/hooks/use-auth';

export default function ProfileScreen() {
  const { user, logout } = useAuth();
  const appVersion = Application.nativeApplicationVersion ?? appConfig.expo.version;

  const signOut = async () => {
    try {
      await logout();
      router.replace('/login');
    } catch (error) {
      Alert.alert('Unable to sign out', error instanceof Error ? error.message : 'Please try again.');
    }
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView contentContainerStyle={styles.content}>
        <CustomHeader title="Profile" subtitle="Manage your account and preferences" />
        <View style={styles.identity}>
          <View style={styles.avatar}><Text style={styles.avatarText}>{user?.name.charAt(0).toUpperCase() ?? '?'}</Text></View>
          <Text style={styles.name}>{user?.name ?? 'No account connected'}</Text>
          <Text style={styles.email}>{user?.identifier ?? 'Demo profile'}</Text>
          <View style={styles.demo}><Text style={styles.demoText}>{user ? 'ACCOUNT CONNECTED' : 'LOCAL DEMO'}</Text></View>
        </View>
        <Text style={styles.section}>Account</Text>
        <View style={styles.menu}>
          <ProfileRow icon="person-outline" label="Personal information" detail={user?.identifier ?? 'No personal details stored'} onPress={() => user ? router.push('/profile-edit') : Alert.alert('Sign in required', 'Sign in to edit your personal information.')} />
          <ProfileRow icon="settings-outline" label="Settings" detail="Preferences and privacy" onPress={() => router.push('/settings')} />
          <ProfileRow icon="notifications-outline" label="Notifications" detail="Sample payment and account updates" onPress={() => router.push('/notifications')} />
          <ProfileRow icon="shield-checkmark-outline" label="Security" detail={user ? 'Password-protected account' : 'No account connected'} onPress={() => Alert.alert('Security settings', user ? 'Your account is protected by a hashed password and expiring authentication token.' : 'Sign in to connect your account.')} />
        </View>
        <Pressable style={styles.logout} onPress={() => Alert.alert(user ? 'Sign out' : 'Exit demo', user ? 'Sign out of your Pay Gateway account?' : 'There is no active account session.', [{ text: 'Cancel', style: 'cancel' }, { text: user ? 'Sign out' : 'Go to sign in', onPress: () => user ? void signOut() : router.push('/login') }])}>
          <Ionicons name="log-out-outline" size={19} color={colors.danger} />
          <Text style={styles.logoutText}>{user ? 'Sign out' : 'Exit demo'}</Text>
        </Pressable>
        <Text style={styles.version}>PAY GATEWAY · VERSION {appVersion}</Text>
      </ScrollView>
    </SafeAreaView>
  );
}

function ProfileRow({ icon, label, detail, onPress }: { icon: keyof typeof Ionicons.glyphMap; label: string; detail: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={styles.row}>
      <View style={styles.rowIcon}><Ionicons name={icon} size={18} color={colors.primaryLight} /></View>
      <View style={styles.rowCopy}><Text style={styles.rowTitle}>{label}</Text><Text style={styles.rowDetail}>{detail}</Text></View>
      <Ionicons name="chevron-forward" size={16} color={colors.faint} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.lg, paddingTop: spacing.md, paddingBottom: 28 },
  identity: { alignItems: 'center', backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, borderRadius: 18, padding: 21, marginBottom: 23 },
  avatar: { width: 68, height: 68, borderRadius: 22, backgroundColor: colors.primaryTint, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.border },
  avatarText: { color: colors.primary, fontSize: 21, fontWeight: '800' },
  name: { color: colors.text, fontWeight: '700', fontSize: 17, marginTop: 12 },
  email: { color: colors.muted, fontSize: 12, marginTop: 4 },
  demo: { backgroundColor: colors.primaryTint, paddingHorizontal: 9, paddingVertical: 5, borderRadius: 7, marginTop: 12 },
  demoText: { color: colors.primaryLight, fontSize: 10, letterSpacing: 0.6, fontWeight: '800' },
  section: { color: colors.text, fontSize: 15, fontWeight: '700', marginBottom: 11 },
  menu: { backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, borderRadius: 16, paddingHorizontal: 13 },
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 66, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border, gap: 11 },
  rowIcon: { width: 36, height: 36, borderRadius: 12, backgroundColor: colors.primaryTint, alignItems: 'center', justifyContent: 'center' },
  rowCopy: { flex: 1 },
  rowTitle: { color: colors.text, fontSize: 13, fontWeight: '600' },
  rowDetail: { color: colors.muted, fontSize: 11, marginTop: 4 },
  logout: { flexDirection: 'row', height: 52, alignItems: 'center', justifyContent: 'center', gap: 8, borderRadius: 13, borderWidth: 1, borderColor: colors.dangerTint, marginTop: 20 },
  logoutText: { color: colors.danger, fontSize: 13, fontWeight: '700' },
  version: { color: colors.faint, textAlign: 'center', fontSize: 10, letterSpacing: 1, marginTop: 22 },
});

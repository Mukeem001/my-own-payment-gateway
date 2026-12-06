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

  const editProfile = () => {
    if (user) {
      router.push('/profile-edit');
      return;
    }

    Alert.alert('Sign in required', 'Sign in to edit your personal information.');
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView contentContainerStyle={styles.content}>
        <CustomHeader title="Profile" subtitle="Manage your account and preferences" />
        <View style={styles.identity}>
          <View style={styles.identityTop}>
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>{user?.name.charAt(0).toUpperCase() ?? '?'}</Text>
            </View>
            <View style={styles.identityCopy}>
              <Text style={styles.eyebrow}>MY ACCOUNT</Text>
              <Text style={styles.name} numberOfLines={1}>{user?.name ?? 'No account connected'}</Text>
              {user?.email ? <Text style={styles.email} numberOfLines={1}>{user.email}</Text> : null}
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Edit personal information"
              hitSlop={8}
              onPress={editProfile}
              style={styles.editButton}>
              <Ionicons name="create-outline" size={15} color={colors.primaryLight} />
              <Text style={styles.editLabel}>Edit</Text>
            </Pressable>
          </View>
          <View style={styles.identityFooter}>
            <View style={[styles.statusDot, user ? styles.statusConnected : styles.statusDemo]} />
            <Text style={styles.statusText}>{user ? 'Account connected' : 'Local demo'}</Text>
            <Text style={styles.statusDivider}>·</Text>
            <Text style={styles.statusHint}>{user ? 'Personal account' : 'Sign in to sync details'}</Text>
          </View>
        </View>
        <Text style={styles.section}>ACCOUNT</Text>
        <View style={styles.menu}>
          <ProfileRow icon="person-outline" label="Personal information" detail="Update your account details" onPress={editProfile} />
          <ProfileRow icon="settings-outline" label="Settings" detail="Preferences and privacy" onPress={() => router.push('/settings')} />
          <ProfileRow icon="notifications-outline" label="Notifications" detail="Payment and account updates" onPress={() => router.push('/notifications')} />
          <ProfileRow icon="shield-checkmark-outline" label="Security" detail={user ? 'Password-protected account' : 'Sign in to secure your account'} onPress={() => Alert.alert('Security settings', user ? 'Your account is protected by a hashed password and expiring authentication token.' : 'Sign in to connect your account.')} />
        </View>
        <Pressable style={styles.logout} onPress={() => Alert.alert(user ? 'Sign out' : 'Exit demo', user ? 'Sign out of your Pay Gateway account?' : 'There is no active account session.', [{ text: 'Cancel', style: 'cancel' }, { text: user ? 'Sign out' : 'Go to sign in', onPress: () => user ? void signOut() : router.push('/login') }])}>
          <Ionicons name="log-out-outline" size={19} color={colors.primaryLight} />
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
  content: { padding: spacing.md, paddingTop: spacing.sm, paddingBottom: 20 },
  identity: {
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 20,
    padding: 17,
    marginBottom: 21,
    shadowColor: colors.text,
    shadowOpacity: 0.05,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 5 },
    elevation: 2,
  },
  identityTop: { flexDirection: 'row', alignItems: 'center', gap: 13 },
  avatar: { width: 60, height: 60, borderRadius: 30, backgroundColor: colors.primaryTint, alignItems: 'center', justifyContent: 'center', borderWidth: 3, borderColor: '#F7FAFC' },
  avatarText: { color: colors.primary, fontSize: 23, fontWeight: '800' },
  identityCopy: { flex: 1, minWidth: 0, gap: 3 },
  eyebrow: { color: colors.primaryLight, fontSize: 9, fontWeight: '800', letterSpacing: 1.1 },
  name: { color: colors.text, fontWeight: '700', fontSize: 17 },
  email: { color: colors.muted, fontSize: 12, marginTop: 1 },
  editButton: { height: 36, borderRadius: 12, backgroundColor: colors.primaryTint, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, paddingHorizontal: 10 },
  editLabel: { color: colors.primaryLight, fontSize: 12, fontWeight: '700' },
  identityFooter: { flexDirection: 'row', alignItems: 'center', marginTop: 15, paddingTop: 13, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  statusDot: { width: 7, height: 7, borderRadius: 4, marginRight: 7 },
  statusConnected: { backgroundColor: colors.success },
  statusDemo: { backgroundColor: colors.warning },
  statusText: { color: colors.text, fontSize: 11, fontWeight: '700' },
  statusDivider: { color: colors.faint, fontSize: 13, marginHorizontal: 7 },
  statusHint: { color: colors.muted, fontSize: 11, flexShrink: 1 },
  section: { color: colors.faint, fontSize: 10, fontWeight: '800', letterSpacing: 1, marginBottom: 9, marginLeft: 3 },
  menu: {
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 18,
    paddingHorizontal: 14,
  },
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 64, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border, gap: 12 },
  rowIcon: { width: 40, height: 40, borderRadius: 14, backgroundColor: colors.primaryTint, alignItems: 'center', justifyContent: 'center' },
  rowCopy: { flex: 1 },
  rowTitle: { color: colors.text, fontSize: 13, fontWeight: '600' },
  rowDetail: { color: colors.muted, fontSize: 11, marginTop: 4 },
  logout: { flexDirection: 'row', height: 50, alignItems: 'center', justifyContent: 'center', gap: 8, borderRadius: 13, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card, marginTop: 15 },
  logoutText: { color: colors.primary, fontSize: 13, fontWeight: '700' },
  version: { color: colors.faint, textAlign: 'center', fontSize: 10, letterSpacing: 1, marginTop: 8 },
});

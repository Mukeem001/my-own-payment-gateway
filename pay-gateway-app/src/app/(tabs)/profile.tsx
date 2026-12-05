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
              <Text style={styles.name} numberOfLines={1}>{user?.name ?? 'No account connected'}</Text>
              <Text style={styles.identitySubtitle} numberOfLines={1}>
                {user ? 'Your Pay Gateway account' : 'Sign in to manage your account'}
              </Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Edit personal information"
              hitSlop={8}
              onPress={editProfile}
              style={styles.editButton}>
              <Ionicons name="create-outline" size={18} color={colors.primaryLight} />
            </Pressable>
          </View>
          <View style={styles.identityDetails}>
            <ProfileDetail label="Email" value={user?.email || 'Not added'} icon="mail-outline" />
            <View style={styles.detailDivider} />
            <ProfileDetail label="Mobile" value={user?.mobile || 'Not added'} icon="call-outline" />
          </View>
          <View style={styles.demo}>
            <Ionicons
              name={user ? 'checkmark-circle' : 'information-circle'}
              size={13}
              color={user ? colors.success : colors.primaryLight}
            />
            <Text style={styles.demoText}>{user ? 'ACCOUNT CONNECTED' : 'LOCAL DEMO'}</Text>
          </View>
        </View>
        <Text style={styles.section}>Account</Text>
        <View style={styles.menu}>
          <ProfileRow icon="person-outline" label="Personal information" detail={user?.identifier ?? 'No personal details stored'} onPress={editProfile} />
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

function ProfileDetail({ label, value, icon }: { label: string; value: string; icon: keyof typeof Ionicons.glyphMap }) {
  return (
    <View style={styles.detailItem}>
      <Ionicons name={icon} size={14} color={colors.muted} />
      <View style={styles.detailCopy}>
        <Text style={styles.detailLabel}>{label}</Text>
        <Text style={styles.detailValue} numberOfLines={1}>{value}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.md, paddingTop: spacing.sm, paddingBottom: 24 },
  identity: { backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, borderRadius: 17, padding: 14, marginBottom: 18 },
  identityTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  avatar: { width: 52, height: 52, borderRadius: 17, backgroundColor: colors.primaryTint, alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: colors.primary, fontSize: 20, fontWeight: '800' },
  identityCopy: { flex: 1, gap: 4 },
  name: { color: colors.text, fontWeight: '700', fontSize: 16 },
  identitySubtitle: { color: colors.muted, fontSize: 11 },
  editButton: { width: 34, height: 34, borderRadius: 11, backgroundColor: colors.primaryTint, alignItems: 'center', justifyContent: 'center' },
  identityDetails: { flexDirection: 'row', alignItems: 'center', marginTop: 12, paddingTop: 11, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  detailItem: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 7, minWidth: 0 },
  detailCopy: { flex: 1, minWidth: 0 },
  detailLabel: { color: colors.faint, fontSize: 10, fontWeight: '600', marginBottom: 3 },
  detailValue: { color: colors.text, fontSize: 11, fontWeight: '600' },
  detailDivider: { width: StyleSheet.hairlineWidth, height: 28, backgroundColor: colors.border, marginHorizontal: 10 },
  demo: { flexDirection: 'row', alignSelf: 'flex-start', alignItems: 'center', gap: 5, backgroundColor: colors.primaryTint, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 7, marginTop: 10 },
  demoText: { color: colors.primaryLight, fontSize: 9, letterSpacing: 0.5, fontWeight: '800' },
  section: { color: colors.text, fontSize: 15, fontWeight: '700', marginBottom: 8 },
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

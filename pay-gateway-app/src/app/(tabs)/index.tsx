import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { ApiErrorState, BalanceCard, CustomHeader, LoadingIndicator, StatisticsCard, TransactionCard } from '@/components/fintech-ui';
import { colors, spacing } from '@/constants/design';
import { api } from '@/services/api';
import { useApiResource } from '@/hooks/use-api-resource';

const formatAmount = (value: number | undefined) =>
  value === undefined ? '—' : `₹${value.toLocaleString('en-IN')}`;

export default function DashboardScreen() {
  const { data, loading, error, refresh } = useApiResource(api.dashboard);
  const week = data?.weeklyCredits ?? [];
  const maxCredit = Math.max(1, ...week.map((day) => day.total));
  const recent = data?.recentTransactions ?? [];
  const unverifiedCount = data?.statusCounts.unverified ?? 0;
  const verifiedCount = data?.statusCounts.verified ?? 0;

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <CustomHeader
          title="Payments overview"
          subtitle="Your account · synced payment alerts"
          right={
            <Pressable onPress={() => router.push('/notifications')} style={styles.headerAction}>
              <Ionicons name="notifications-outline" size={20} color={colors.text} />
            </Pressable>
          }
        />
        <BalanceCard
          label="Detected credit alerts"
          amount={formatAmount(data?.creditAlertsTotal)}
          badge="UNVERIFIED"
          helperText="Parsed SMS alerts · not a verified bank balance"
        />

        <View style={styles.sectionHeading}>
          <Text style={styles.sectionTitle}>Payment activity</Text>
          <Text style={styles.demoLabel}>LIVE ACCOUNT DATA</Text>
        </View>
        <View style={styles.statGrid}>
          <StatisticsCard label="Credit alerts today" value={formatAmount(data?.todayCreditAlertsTotal)} icon="arrow-down-circle-outline" color={colors.success} />
          <StatisticsCard label="All alerts" value={data ? `${data.transactionCount}` : '—'} icon="receipt-outline" />
          <StatisticsCard label="Verified" value={`${verifiedCount}`} icon="checkmark-circle-outline" color={colors.success} />
          <StatisticsCard label="Unverified SMS" value={`${unverifiedCount}`} icon="time-outline" color={colors.warning} />
        </View>

        <View style={styles.connection}>
          <View style={styles.connectionIcon}><Ionicons name="server-outline" size={17} color={colors.primaryLight} /></View>
          <View style={styles.connectionCopy}>
            <Text style={styles.connectionTitle}>{error ? 'Backend unavailable' : 'Backend connected'}</Text>
            <Text style={styles.connectionText}>
              {error ? 'Live data could not be loaded.' : `${data?.transactionCount ?? 0} saved transaction alerts`}
            </Text>
          </View>
          <View style={[styles.statusDot, error ? styles.statusError : null]} />
        </View>
        {loading ? <LoadingIndicator label="Loading your dashboard…" /> : null}
        {error ? <ApiErrorState message={error} onRetry={refresh} /> : null}

        <View style={styles.sectionHeading}>
          <Text style={styles.sectionTitle}>Quick actions</Text>
        </View>
        <View style={styles.quickActions}>
          <Pressable onPress={() => router.push('/payment-orders')} style={styles.quickAction}>
            <View style={styles.quickIcon}><Ionicons name="qr-code-outline" size={18} color={colors.success} /></View>
            <Text style={styles.quickLabel}>Create QR</Text>
          </Pressable>
          <Pressable onPress={() => router.push('/transactions')} style={styles.quickAction}>
            <View style={styles.quickIcon}><Ionicons name="receipt-outline" size={18} color={colors.primaryLight} /></View>
            <Text style={styles.quickLabel}>Transactions</Text>
          </Pressable>
          <Pressable onPress={() => router.push('/(tabs)/monitor')} style={styles.quickAction}>
            <View style={styles.quickIcon}><Ionicons name="scan-outline" size={18} color={colors.success} /></View>
            <Text style={styles.quickLabel}>SMS monitor</Text>
          </Pressable>
          <Pressable onPress={() => router.push('/settings')} style={styles.quickAction}>
            <View style={styles.quickIcon}><Ionicons name="settings-outline" size={18} color={colors.warning} /></View>
            <Text style={styles.quickLabel}>Settings</Text>
          </Pressable>
        </View>

        <Pressable
          onPress={() => router.push('/website-orders')}
          style={styles.websiteOrdersAction}
          accessibilityRole="button"
          accessibilityLabel="Open website orders"
        >
          <View style={styles.websiteOrdersIcon}>
            <Ionicons name="globe-outline" size={19} color={colors.primaryLight} />
          </View>
          <View style={styles.websiteOrdersCopy}>
            <Text style={styles.websiteOrdersTitle}>Website orders</Text>
            <Text style={styles.websiteOrdersDescription}>View checkout amounts and matching status</Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={colors.faint} />
        </Pressable>

        <View style={styles.sectionHeading}>
          <Text style={styles.sectionTitle}>Credit alerts · 7 days</Text>
          <Text style={styles.chartValue}>{formatAmount(week.reduce((sum, day) => sum + day.total, 0))}</Text>
        </View>
        <View style={styles.chart}>
          <View style={styles.chartBars}>
            {week.map((day) => (
              <View key={day.date} style={styles.barSlot}>
                <View style={[styles.bar, { height: `${day.total ? Math.max(8, day.total / maxCredit * 100) : 3}%` }]} />
              </View>
            ))}
          </View>
          <View style={styles.chartDays}>
            {week.map((day) => <Text style={styles.day} key={day.date}>{new Date(`${day.date}T12:00:00`).toLocaleDateString('en-IN', { weekday: 'narrow' })}</Text>)}
          </View>
        </View>

        <View style={styles.sectionHeading}>
          <Text style={styles.sectionTitle}>Recent activity</Text>
          <Pressable onPress={() => router.push('/transactions')}><Text style={styles.viewAll}>View all</Text></Pressable>
        </View>
        <View style={styles.transactions}>
          {recent.map((transaction) => (
            <TransactionCard key={transaction.id} item={transaction} onPress={() => router.push({ pathname: '/transactions/[id]', params: { id: transaction.id } })} />
          ))}
          {!loading && !error && recent.length === 0 ? <Text style={styles.noActivity}>No transactions synced yet. Use manual SMS sync to add authorized payment alerts.</Text> : null}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  content: { paddingHorizontal: spacing.lg, paddingTop: spacing.md, paddingBottom: 24 },
  headerAction: { width: 42, height: 42, borderRadius: 13, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
  sectionHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 13, marginTop: 1 },
  sectionTitle: { color: colors.text, fontSize: 17, fontWeight: '700' },
  demoLabel: { color: colors.primaryLight, fontSize: 10, fontWeight: '800', letterSpacing: 0.8 },
  statGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' },
  connection: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, borderRadius: 15, padding: 13, marginTop: 2, marginBottom: 26 },
  connectionIcon: { width: 34, height: 34, borderRadius: 11, backgroundColor: colors.primaryTint, alignItems: 'center', justifyContent: 'center' },
  connectionCopy: { flex: 1, marginLeft: 10 },
  connectionTitle: { color: colors.text, fontSize: 13, fontWeight: '600' },
  connectionText: { color: colors.muted, fontSize: 11, marginTop: 4 },
  statusDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.faint, marginHorizontal: 4 },
  statusError: { backgroundColor: colors.danger },
  quickActions: { flexDirection: 'row', justifyContent: 'space-between', marginTop: -4, marginBottom: 24 },
  quickAction: { width: '23%', alignItems: 'center', backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, borderRadius: 15, paddingVertical: 13 },
  quickIcon: { width: 34, height: 34, borderRadius: 11, backgroundColor: colors.cardRaised, alignItems: 'center', justifyContent: 'center' },
  quickLabel: { color: colors.muted, fontSize: 11, fontWeight: '600', marginTop: 8 },
  websiteOrdersAction: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, borderRadius: 15, padding: 13, marginTop: -12, marginBottom: 24 },
  websiteOrdersIcon: { width: 38, height: 38, borderRadius: 12, backgroundColor: colors.primaryTint, alignItems: 'center', justifyContent: 'center' },
  websiteOrdersCopy: { flex: 1 },
  websiteOrdersTitle: { color: colors.text, fontSize: 13, fontWeight: '700' },
  websiteOrdersDescription: { color: colors.muted, fontSize: 11, marginTop: 3 },
  chartValue: { color: colors.text, fontSize: 13, fontWeight: '700' },
  chartLabel: { color: colors.muted, fontWeight: '400', fontSize: 11 },
  chart: { backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, borderRadius: 16, padding: 16, height: 145, marginBottom: 25 },
  chartBars: { flex: 1, flexDirection: 'row', alignItems: 'flex-end', gap: 12 },
  barSlot: { height: '100%', flex: 1, justifyContent: 'flex-end', alignItems: 'center' },
  bar: { width: '75%', backgroundColor: colors.primary, borderRadius: 5, minHeight: 8 },
  chartDays: { flexDirection: 'row', justifyContent: 'space-around', marginTop: 9 },
  day: { color: colors.faint, fontSize: 11 },
  viewAll: { color: colors.primaryLight, fontSize: 12, fontWeight: '600' },
  transactions: { backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, borderRadius: 16, paddingHorizontal: 13 },
  noActivity: { color: colors.muted, fontSize: 12, lineHeight: 18, paddingVertical: 16 },
});

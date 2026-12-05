import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useMemo, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { ApiErrorState, BalanceCard, CustomHeader, LoadMoreButton, LoadingIndicator, StatisticsCard, TransactionCard, TRANSACTION_PAGE_SIZE } from '@/components/fintech-ui';
import { colors, spacing } from '@/constants/design';
import { api } from '@/services/api';
import { useApiResource, usePaginatedApiResource } from '@/hooks/use-api-resource';

const formatAmount = (value: number | undefined) =>
  value === undefined ? '—' : `₹${value.toLocaleString('en-IN')}`;

export default function DashboardScreen() {
  const { data, loading, error, refresh } = useApiResource(api.dashboard);
  const {
    data: transactions,
    loading: transactionsLoading,
    error: transactionsError,
    refresh: refreshTransactions,
    hasMore: transactionsHasMore,
    loadingMore: transactionsLoadingMore,
    loadMore: loadMoreTransactions,
  } = usePaginatedApiResource(api.transactions, TRANSACTION_PAGE_SIZE);
  const [visibleTransactionCount, setVisibleTransactionCount] = useState(TRANSACTION_PAGE_SIZE);
  const week = data?.weeklyCredits ?? [];
  const maxCredit = Math.max(1, ...week.map((day) => day.total));
  const creditTransactions = useMemo(
    () => (transactions ?? []).filter((transaction) => transaction.direction === 'credit'),
    [transactions],
  );
  const refreshAll = () => {
    refresh();
    void refreshTransactions();
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        refreshControl={(
          <RefreshControl
            refreshing={Boolean(data && loading)}
            onRefresh={refreshAll}
            colors={[colors.primaryLight]}
            tintColor={colors.primaryLight}
            progressBackgroundColor={colors.card}
          />
        )}
      >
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
          <StatisticsCard label="Credit transactions" value={loading ? '—' : `${data?.creditTransactionCount ?? 0}`} icon="receipt-outline" />
          <StatisticsCard label="Verified credits" value={loading ? '—' : `${data?.verifiedCreditCount ?? 0}`} icon="checkmark-circle-outline" color={colors.success} />
          <StatisticsCard label="Unverified credits" value={loading ? '—' : `${data?.unverifiedCreditCount ?? 0}`} icon="time-outline" color={colors.warning} />
        </View>

        <View style={styles.connection}>
          <View style={styles.connectionIcon}><Ionicons name="server-outline" size={17} color={colors.primaryLight} /></View>
          <View style={styles.connectionCopy}>
            <Text style={styles.connectionTitle}>{error ? 'Backend unavailable' : 'Backend connected'}</Text>
            <Text style={styles.connectionText}>
              {error
                ? 'Live data could not be loaded.'
                : transactionsLoading
                  ? 'Loading credit transactions…'
                  : `${data?.creditTransactionCount ?? 0} saved credit transactions`}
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
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="View all credit alerts from the last 7 days"
            onPress={() => router.push({ pathname: '/transactions', params: { filter: 'Last 7 days' } })}
            style={styles.chartHeading}
          >
            <View>
              <Text style={styles.sectionTitle}>Credit alerts · 7 days</Text>
              <Text style={styles.chartHint}>Tap to filter and view transactions</Text>
            </View>
            <View style={styles.chartHeadingAction}>
              <Text style={styles.chartValue}>{formatAmount(week.reduce((sum, day) => sum + day.total, 0))}</Text>
              <Ionicons name="chevron-forward" size={16} color={colors.primaryLight} />
            </View>
          </Pressable>
        </View>
        <View style={styles.chart}>
          <View style={styles.chartBars}>
            {week.map((day) => (
              <Pressable
                key={day.date}
                accessibilityRole="button"
                accessibilityLabel={`View credit alerts for ${new Date(`${day.date}T12:00:00`).toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' })}: ${formatAmount(day.total)}`}
                onPress={() => router.push({ pathname: '/transactions', params: { date: day.date } })}
                style={({ pressed }) => [styles.barSlot, pressed && styles.barPressed]}
              >
                <Text style={styles.barAmount}>{day.total ? formatAmount(day.total) : ''}</Text>
                <View style={[styles.bar, { height: `${day.total ? Math.max(8, day.total / maxCredit * 100) : 3}%` }]} />
              </Pressable>
            ))}
          </View>
          <View style={styles.chartDays}>
            {week.map((day) => (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Filter credits for ${day.date}`}
                key={day.date}
                onPress={() => router.push({ pathname: '/transactions', params: { date: day.date } })}
                style={styles.chartDayButton}
              >
                <Text style={styles.day}>{new Date(`${day.date}T12:00:00`).toLocaleDateString('en-IN', { weekday: 'narrow' })}</Text>
              </Pressable>
            ))}
          </View>
        </View>

        <View style={styles.sectionHeading}>
          <Text style={styles.sectionTitle}>Recent activity</Text>
          <Pressable onPress={() => router.push('/transactions')}><Text style={styles.viewAll}>View all</Text></Pressable>
        </View>
        {transactionsLoading ? <LoadingIndicator label="Loading credit transactions…" /> : null}
        {transactionsError ? <ApiErrorState message={transactionsError} onRetry={refreshTransactions} /> : null}
        <View style={styles.transactions}>
          {creditTransactions.slice(0, visibleTransactionCount).map((transaction) => (
            <TransactionCard key={transaction.id} item={transaction} onPress={() => router.push({ pathname: '/transactions/[id]', params: { id: transaction.id } })} />
          ))}
          {!transactionsLoading && !transactionsError && creditTransactions.length === 0 ? <Text style={styles.noActivity}>No credit transactions synced yet. Use manual SMS sync to add authorized payment alerts.</Text> : null}
        </View>
        <LoadMoreButton
          remaining={creditTransactions.length - visibleTransactionCount}
          hasMore={transactionsHasMore}
          loading={transactionsLoadingMore}
          onPress={() => {
            setVisibleTransactionCount((count) => count + TRANSACTION_PAGE_SIZE);
            if (transactionsHasMore) void loadMoreTransactions();
          }}
        />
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
  chartHeading: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  chartHint: { color: colors.muted, fontSize: 11, marginTop: 4 },
  chartHeadingAction: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  chart: { backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, borderRadius: 16, padding: 16, height: 145, marginBottom: 25 },
  chartBars: { flex: 1, flexDirection: 'row', alignItems: 'flex-end', gap: 12 },
  barSlot: { height: '100%', flex: 1, justifyContent: 'flex-end', alignItems: 'center' },
  barPressed: { opacity: 0.65 },
  barAmount: { color: colors.muted, fontSize: 8, minHeight: 11, textAlign: 'center' },
  bar: { width: '75%', backgroundColor: colors.primary, borderRadius: 5, minHeight: 8 },
  chartDays: { flexDirection: 'row', justifyContent: 'space-around', marginTop: 9 },
  chartDayButton: { flex: 1, alignItems: 'center' },
  day: { color: colors.faint, fontSize: 11 },
  viewAll: { color: colors.primaryLight, fontSize: 12, fontWeight: '600' },
  transactions: { backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, borderRadius: 16, paddingHorizontal: 13 },
  noActivity: { color: colors.muted, fontSize: 12, lineHeight: 18, paddingVertical: 16 },
});

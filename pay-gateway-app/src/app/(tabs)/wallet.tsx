import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ApiErrorState, BalanceCard, CustomHeader, EmptyState, LoadMoreButton, LoadingIndicator, StatisticsCard, TransactionCard, TRANSACTION_PAGE_SIZE } from '@/components/fintech-ui';
import { colors, spacing } from '@/constants/design';
import { api } from '@/services/api';
import { useApiResource, usePaginatedApiResource } from '@/hooks/use-api-resource';

export default function WalletScreen() {
  const { data, loading, error, refresh } = useApiResource(api.wallet);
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
  const creditTransactions = useMemo(
    () => (transactions ?? []).filter((transaction) => transaction.direction === 'credit'),
    [transactions],
  );
  const weekly = data?.weeklyCredits ?? [];
  const maxCredit = Math.max(1, ...weekly.map((day) => day.total));

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView contentContainerStyle={styles.content}>
        <CustomHeader title="Wallet" subtitle="Verified balance requires a connected payment source" />
        <BalanceCard
          label="Verified bank balance"
          amount={data?.verifiedBalance === null ? '—' : data ? `₹${data.verifiedBalance?.toLocaleString('en-IN')}` : '—'}
          badge="NOT CONNECTED"
          helperText="SMS payment alerts are unverified and never count as wallet funds"
        />
        <View style={styles.stats}>
          <StatisticsCard label="Credit alert total" value={data ? `₹${data.creditAlertsTotal.toLocaleString('en-IN')}` : '—'} icon="arrow-down-circle-outline" color={colors.success} />
          <StatisticsCard label="Credit transactions" value={loading ? '—' : `${data?.creditTransactionCount ?? 0}`} icon="receipt-outline" />
        </View>
        {loading || transactionsLoading ? <LoadingIndicator label="Loading wallet activity…" /> : null}
        {error ? <ApiErrorState message={error} onRetry={refresh} /> : null}
        {transactionsError ? <ApiErrorState message={transactionsError} onRetry={refreshTransactions} /> : null}
        <View style={styles.info}>
          <View style={styles.infoIcon}><Ionicons name="information-circle-outline" size={18} color={colors.primaryLight} /></View>
          <View style={styles.infoCopy}>
            <Text style={styles.infoTitle}>Alerts are not a bank balance</Text>
            <Text style={styles.infoText}>Amounts below come from manually synced SMS metadata. They are not verified funds and do not change a wallet balance.</Text>
          </View>
        </View>
        <View style={styles.heading}>
          <Text style={styles.section}>Balance activity</Text>
          <Text style={styles.period}>CREDIT ALERTS · 7 DAYS</Text>
        </View>
        <View style={styles.history}>
          {weekly.map((day) => (
            <View key={day.date} style={styles.historyColumn}>
              <View style={[styles.historyBar, { height: `${day.total ? Math.max(8, day.total / maxCredit * 100) : 3}%` }]} />
            </View>
          ))}
        </View>
        <View style={styles.heading}>
          <Text style={styles.section}>Wallet activity</Text>
          <Text onPress={() => router.push('/transactions')} style={styles.link}>See all</Text>
        </View>
        <View style={styles.list}>
          {creditTransactions.slice(0, visibleTransactionCount).map((item) => <TransactionCard key={item.id} item={item} onPress={() => router.push({ pathname: '/transactions/[id]', params: { id: item.id } })} />)}
          {!transactionsLoading && !transactionsError && creditTransactions.length === 0 ? <EmptyState title="No credit transactions" description="Manually sync authorized SMS metadata from the monitor page." icon="wallet-outline" /> : null}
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
  content: { padding: spacing.lg, paddingTop: spacing.md, paddingBottom: 25 },
  stats: { flexDirection: 'row', justifyContent: 'space-between' },
  info: { backgroundColor: colors.primaryTint, borderWidth: 1, borderColor: colors.border, borderRadius: 15, padding: 13, flexDirection: 'row', gap: 10, marginTop: 1, marginBottom: 24 },
  infoIcon: { width: 33, height: 33, borderRadius: 11, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  infoCopy: { flex: 1 },
  infoTitle: { color: colors.text, fontWeight: '700', fontSize: 13 },
  infoText: { color: colors.muted, fontSize: 12, lineHeight: 17, marginTop: 4 },
  heading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 },
  section: { color: colors.text, fontSize: 16, fontWeight: '700' },
  period: { color: colors.faint, fontSize: 10, fontWeight: '700', letterSpacing: 0.6 },
  history: { height: 120, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, borderRadius: 16, padding: 15, flexDirection: 'row', alignItems: 'flex-end', gap: 13, marginBottom: 23 },
  historyColumn: { flex: 1, height: '100%', justifyContent: 'flex-end', alignItems: 'center' },
  historyBar: { width: '70%', minHeight: 8, backgroundColor: colors.primary, borderRadius: 5 },
  link: { color: colors.primaryLight, fontSize: 12, fontWeight: '600' },
  list: { backgroundColor: colors.card, borderRadius: 18, paddingHorizontal: 13 },
});

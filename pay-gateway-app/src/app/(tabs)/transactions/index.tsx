import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ApiErrorState, CustomButton, CustomHeader, EmptyState, FilterModal, LoadingIndicator, SearchBar, TransactionCard } from '@/components/fintech-ui';
import { colors, spacing } from '@/constants/design';
import { api } from '@/services/api';
import { useApiResource } from '@/hooks/use-api-resource';
import { useSmsPayments } from '@/hooks/use-sms-payments';
import { toSmsTransaction } from '@/utils/sms-transaction';

export default function TransactionsScreen() {
  const { data: serverTransactions, loading, error, refresh } = useApiResource(api.transactions);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('SMS detected');
  const [filterOpen, setFilterOpen] = useState(false);
  const { alerts } = useSmsPayments();
  const smsTransactions = useMemo(() => alerts.map(toSmsTransaction), [alerts]);
  const allTransactions = useMemo(() => {
    const savedSourceIds = new Set((serverTransactions ?? []).map((item) => item.sourceId));
    const notYetSynced = smsTransactions.filter((item) => !savedSourceIds.has(item.sourceId));
    return [...notYetSynced, ...(serverTransactions ?? [])];
  }, [serverTransactions, smsTransactions]);
  const visibleTransactions = useMemo(() => allTransactions.filter((item) => {
    const matchesText = `${item.name} ${item.reference} ${item.source} ${item.id}`.toLowerCase().includes(query.toLowerCase());
    const ageDays = item.ageDays ?? Number.POSITIVE_INFINITY;
    const today = ageDays === 0 || item.date.startsWith('Today');
    const matchesFilter = filter === 'All'
      || (filter === 'SMS detected' && item.status === 'unverified')
      || (filter === 'Credit' && item.direction === 'credit')
      || (filter === 'Debit' && item.direction === 'debit')
      || (filter === 'Today' && today)
      || (filter === 'Last 7 days' && ageDays <= 7)
      || (filter === 'Last 30 days' && ageDays <= 30)
      || item.status === filter.toLowerCase();
    return matchesText && matchesFilter;
  }), [allTransactions, filter, query]);

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <CustomHeader title="Transactions" subtitle="Saved account activity and unsynced device alerts" />
        <View style={styles.searchRow}>
          <View style={styles.searchFill}><SearchBar value={query} onChangeText={setQuery} /></View>
          <Pressable onPress={() => setFilterOpen(true)} style={styles.filterButton}>
            <Ionicons name="options-outline" size={19} color={colors.text} />
          </Pressable>
        </View>
        <View style={styles.filterSummary}>
          <Text style={styles.resultCount}>{visibleTransactions.length} transactions</Text>
          <Text style={styles.activeFilter}>{filter === 'All' ? 'All activity' : filter}</Text>
        </View>
        {loading ? <LoadingIndicator label="Loading your transactions…" /> : null}
        {error ? <ApiErrorState message={error} onRetry={refresh} /> : null}
        {visibleTransactions.length ? (
          <View style={styles.list}>
            {visibleTransactions.map((item) => (
              <TransactionCard key={item.id} item={item} onPress={() => router.push({ pathname: '/transactions/[id]', params: { id: item.id } })} />
            ))}
          </View>
        ) : filter === 'SMS detected' ? (
          <>
            <EmptyState title="No SMS payment alerts yet" description="Authorize a bank/payment sender and manually sync its alerts. Other inbox messages are not read." icon="chatbubble-ellipses-outline" />
            <View style={styles.setupButton}>
              <CustomButton title="Set up SMS sync" icon="scan-outline" onPress={() => router.push('/(tabs)/monitor')} />
            </View>
          </>
        ) : (
          <EmptyState title="No matching payments" description="Try another search or clear your filters." icon="search-outline" />
        )}
        <View style={styles.notice}>
          <Ionicons name="shield-checkmark-outline" size={16} color={colors.primaryLight} />
          <Text style={styles.noticeText}>Manually synced SMS metadata is saved to your account. Alerts remain unverified and never count as wallet funds; raw message text is not uploaded.</Text>
        </View>
      </ScrollView>
      <FilterModal visible={filterOpen} selected={filter} onClose={() => setFilterOpen(false)} onSelect={(value) => { setFilter(value); setFilterOpen(false); }} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.lg, paddingTop: spacing.md, paddingBottom: 25 },
  searchRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  searchFill: { flex: 1 },
  filterButton: { width: 48, height: 48, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border },
  filterSummary: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 20, marginBottom: 10 },
  resultCount: { color: colors.text, fontWeight: '700', fontSize: 14 },
  activeFilter: { color: colors.primaryLight, fontSize: 12, fontWeight: '600' },
  list: { backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, borderRadius: 16, paddingHorizontal: 13 },
  notice: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, marginTop: 19, paddingHorizontal: 4 },
  noticeText: { flex: 1, color: colors.muted, fontSize: 12, lineHeight: 17 },
  setupButton: { marginTop: 12 },
});

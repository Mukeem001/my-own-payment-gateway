import { router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useMemo, useState } from 'react';
import { DateTimePicker } from '@expo/ui/community/datetime-picker';
import { Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ApiErrorState, CustomButton, CustomHeader, EmptyState, FilterModal, LoadMoreButton, LoadingIndicator, SearchBar, TransactionCard, TRANSACTION_PAGE_SIZE } from '@/components/fintech-ui';
import { colors, spacing } from '@/constants/design';
import { api } from '@/services/api';
import { usePaginatedApiResource } from '@/hooks/use-api-resource';
import { useSmsPayments } from '@/hooks/use-sms-payments';
import { toSmsTransaction } from '@/utils/sms-transaction';

type DateRange = { start: string; end: string };
type DatePickerTarget = 'start' | 'end';

const indiaDateFormatter = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Kolkata',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

function indiaDateKey(date: Date) {
  const parts = Object.fromEntries(
    indiaDateFormatter.formatToParts(date).map(({ type, value }) => [type, value]),
  );
  return `${parts.year}-${parts.month}-${parts.day}`;
}

function transactionDateKey(value?: string) {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : indiaDateKey(date);
}

function shiftDateKey(dateKey: string, days: number) {
  const [year, month, day] = dateKey.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
}

function localDateKey(date: Date) {
  const pad = (part: number) => String(part).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function dateFromKey(dateKey: string) {
  const [year, month, day] = dateKey.split('-').map(Number);
  return new Date(year, month - 1, day, 12);
}

function isValidDateKey(dateKey: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) return false;
  const date = new Date(`${dateKey}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === dateKey;
}

function displayDate(dateKey: string) {
  if (!isValidDateKey(dateKey)) return dateKey;
  return dateFromKey(dateKey).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export default function TransactionsScreen() {
  const { date: chartDateParam, filter: chartFilterParam } = useLocalSearchParams<{
    date?: string;
    filter?: string;
  }>();
  const {
    data: serverTransactions,
    loading,
    loadingMore,
    error,
    hasMore,
    loadMore,
    refresh,
  } = usePaginatedApiResource(api.transactions, TRANSACTION_PAGE_SIZE);
  const [query, setQuery] = useState('');
  const [selectedFilter, setFilter] = useState('SMS detected');
  const [filterOpen, setFilterOpen] = useState(false);
  const [customRangeOpen, setCustomRangeOpen] = useState(false);
  const [datePickerTarget, setDatePickerTarget] = useState<DatePickerTarget | null>(null);
  const [customRange, setCustomRange] = useState<DateRange | null>(null);
  const [draftRange, setDraftRange] = useState<DateRange>(() => {
    const today = indiaDateKey(new Date());
    return { start: today, end: today };
  });
  const [rangeError, setRangeError] = useState('');
  const { alerts } = useSmsPayments();
  const smsTransactions = useMemo(() => alerts.map(toSmsTransaction), [alerts]);
  const allTransactions = useMemo(() => {
    const savedSourceIds = new Set((serverTransactions ?? []).map((item) => item.sourceId));
    const notYetSynced = smsTransactions.filter((item) => !savedSourceIds.has(item.sourceId));
    return [...notYetSynced, ...(serverTransactions ?? [])];
  }, [serverTransactions, smsTransactions]);
  const creditTransactions = useMemo(
    () => allTransactions.filter((item) => item.direction === 'credit'),
    [allTransactions],
  );
  const [visibleCount, setVisibleCount] = useState(TRANSACTION_PAGE_SIZE);
  const chartDate = typeof chartDateParam === 'string' && isValidDateKey(chartDateParam)
    ? chartDateParam
    : null;
  const filter = chartDate
    ? 'Custom range'
    : chartFilterParam === 'Last 7 days'
      ? 'Last 7 days'
      : selectedFilter;
  const activeCustomRange = useMemo(
    () => chartDate ? { start: chartDate, end: chartDate } : customRange,
    [chartDate, customRange],
  );
  const todayKey = indiaDateKey(new Date());
  const yesterdayKey = shiftDateKey(todayKey, -1);
  const visibleTransactions = useMemo(() => creditTransactions.filter((item) => {
    const matchesText = `${item.name} ${item.reference} ${item.source} ${item.id}`.toLowerCase().includes(query.toLowerCase());
    const dateKey = transactionDateKey(item.occurredAt);
    const ageDays = item.ageDays ?? (dateKey
      ? Math.round((Date.parse(`${todayKey}T00:00:00Z`) - Date.parse(`${dateKey}T00:00:00Z`)) / 86_400_000)
      : item.date.startsWith('Today')
        ? 0
        : item.date.startsWith('Yesterday')
          ? 1
          : null);
    const today = dateKey === todayKey || ageDays === 0 || item.date.startsWith('Today');
    const yesterday = dateKey === yesterdayKey || ageDays === 1 || item.date.startsWith('Yesterday');
    const matchesFilter = filter === 'All'
      || (filter === 'SMS detected' && item.status === 'unverified')
      || (filter === 'Today' && today)
      || (filter === 'Yesterday' && yesterday)
      || (filter === 'Last 7 days' && ageDays !== null && ageDays >= 0 && ageDays <= 6)
      || (filter === 'Last 30 days' && ageDays !== null && ageDays >= 0 && ageDays <= 30)
      || (filter === 'Custom range' && Boolean(activeCustomRange && dateKey && dateKey >= activeCustomRange.start && dateKey <= activeCustomRange.end))
      || item.status === filter.toLowerCase();
    return matchesText && matchesFilter;
  }), [activeCustomRange, creditTransactions, filter, query, todayKey, yesterdayKey]);

  const openCustomRange = () => {
    const today = indiaDateKey(new Date());
    setDraftRange(activeCustomRange ?? { start: today, end: today });
    setRangeError('');
    setDatePickerTarget(Platform.OS === 'ios' ? 'start' : null);
    setCustomRangeOpen(true);
  };

  const updateDraftDate = (target: DatePickerTarget, date: Date) => {
    const selectedKey = localDateKey(date);
    setDraftRange((current) => target === 'start'
      ? {
          start: selectedKey,
          end: current.end < selectedKey ? selectedKey : current.end,
        }
      : {
          start: current.start > selectedKey ? selectedKey : current.start,
          end: selectedKey,
        });
    setRangeError('');
    if (Platform.OS === 'android') setDatePickerTarget(null);
  };

  const applyCustomRange = () => {
    const today = indiaDateKey(new Date());
    if (
      !isValidDateKey(draftRange.start) ||
      !isValidDateKey(draftRange.end) ||
      draftRange.start > draftRange.end ||
      draftRange.end > today
    ) {
      setRangeError('Choose a valid date range that ends today or earlier.');
      return;
    }

    setCustomRange(draftRange);
    setFilter('Custom range');
    router.setParams({ date: undefined, filter: undefined });
    setVisibleCount(TRANSACTION_PAGE_SIZE);
    setCustomRangeOpen(false);
    setDatePickerTarget(null);
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <CustomHeader title="Transactions" subtitle="Saved account activity and unsynced device alerts" />
        <View style={styles.searchRow}>
          <View style={styles.searchFill}>
            <SearchBar
              value={query}
              onChangeText={(value) => {
                setQuery(value);
                setVisibleCount(TRANSACTION_PAGE_SIZE);
              }}
            />
          </View>
          <Pressable onPress={() => setFilterOpen(true)} style={styles.filterButton}>
            <Ionicons name="options-outline" size={19} color={colors.text} />
          </Pressable>
        </View>
        <View style={styles.filterSummary}>
          <Text style={styles.resultCount}>{visibleTransactions.length} transactions</Text>
          <Text style={styles.activeFilter}>
            {filter === 'All'
              ? 'All credits'
              : filter === 'Custom range' && activeCustomRange
                  ? `${displayDate(activeCustomRange.start)} – ${displayDate(activeCustomRange.end)}`
                : filter}
          </Text>
        </View>
        {loading ? <LoadingIndicator label="Loading your transactions…" /> : null}
        {error ? <ApiErrorState message={error} onRetry={refresh} /> : null}
        {visibleTransactions.length ? (
          <View style={styles.list}>
            {visibleTransactions.slice(0, visibleCount).map((item) => (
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
        <LoadMoreButton
          remaining={visibleTransactions.length - visibleCount}
          hasMore={hasMore}
          loading={loadingMore}
          onPress={() => {
            setVisibleCount((count) => count + TRANSACTION_PAGE_SIZE);
            if (hasMore) void loadMore();
          }}
        />
        <View style={styles.notice}>
          <Ionicons name="shield-checkmark-outline" size={16} color={colors.primaryLight} />
          <Text style={styles.noticeText}>Manually synced SMS metadata is saved to your account. Alerts remain unverified and never count as wallet funds; raw message text is not uploaded.</Text>
        </View>
      </ScrollView>
      <FilterModal
        visible={filterOpen}
        selected={filter}
        onClose={() => setFilterOpen(false)}
        onSelect={(value) => {
          setFilterOpen(false);
          router.setParams({ date: undefined, filter: undefined });
          if (value === 'Custom range') {
            openCustomRange();
          } else {
            setCustomRange(null);
            setFilter(value);
            setVisibleCount(TRANSACTION_PAGE_SIZE);
          }
        }}
      />
      <Modal
        visible={customRangeOpen}
        transparent
        animationType="slide"
        onRequestClose={() => {
          setCustomRangeOpen(false);
          setDatePickerTarget(null);
        }}
      >
        <Pressable
          style={styles.rangeScrim}
          onPress={() => {
            setCustomRangeOpen(false);
            setDatePickerTarget(null);
          }}
        >
          <Pressable style={styles.rangeCard} onPress={(event) => event.stopPropagation()}>
            <Text style={styles.rangeTitle}>Custom date range</Text>
            <Text style={styles.rangeSubtitle}>Choose a start and end date.</Text>
            <View style={styles.dateFields}>
              {(['start', 'end'] as const).map((target) => (
                <View key={target} style={styles.dateField}>
                  <Text style={styles.dateLabel}>{target === 'start' ? 'From' : 'To'}</Text>
                  {Platform.OS === 'web' ? (
                    <TextInput
                      accessibilityLabel={`${target === 'start' ? 'Start' : 'End'} date`}
                      value={draftRange[target]}
                      onChangeText={(value) => setDraftRange((current) => ({ ...current, [target]: value }))}
                      placeholder="YYYY-MM-DD"
                      style={styles.dateInput}
                    />
                  ) : (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Choose ${target === 'start' ? 'start' : 'end'} date`}
                      onPress={() => setDatePickerTarget(target)}
                      style={[styles.dateInput, datePickerTarget === target && styles.dateInputSelected]}
                    >
                      <Text style={styles.dateInputText}>{displayDate(draftRange[target])}</Text>
                      <Ionicons name="calendar-outline" size={17} color={colors.primaryLight} />
                    </Pressable>
                  )}
                </View>
              ))}
            </View>
            {Platform.OS === 'ios' && datePickerTarget ? (
              <DateTimePicker
                value={dateFromKey(draftRange[datePickerTarget])}
                mode="date"
                display="inline"
                accentColor={colors.primaryLight}
                maximumDate={dateFromKey(datePickerTarget === 'start' ? draftRange.end : indiaDateKey(new Date()))}
                minimumDate={datePickerTarget === 'end' ? dateFromKey(draftRange.start) : undefined}
                onValueChange={(_event, date) => updateDraftDate(datePickerTarget, date)}
              />
            ) : null}
            {rangeError ? <Text style={styles.rangeError}>{rangeError}</Text> : null}
            <View style={styles.rangeActions}>
              <CustomButton
                title="Cancel"
                variant="secondary"
                onPress={() => {
                  setCustomRangeOpen(false);
                  setDatePickerTarget(null);
                }}
              />
              <CustomButton title="Apply" onPress={applyCustomRange} />
            </View>
          </Pressable>
        </Pressable>
      </Modal>
      {Platform.OS === 'android' && datePickerTarget ? (
        <DateTimePicker
          value={dateFromKey(draftRange[datePickerTarget])}
          mode="date"
          presentation="dialog"
          accentColor={colors.primaryLight}
          maximumDate={dateFromKey(datePickerTarget === 'start' ? draftRange.end : indiaDateKey(new Date()))}
          minimumDate={datePickerTarget === 'end' ? dateFromKey(draftRange.start) : undefined}
          onValueChange={(_event, date) => updateDraftDate(datePickerTarget, date)}
          onDismiss={() => setDatePickerTarget(null)}
        />
      ) : null}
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
  rangeScrim: { flex: 1, justifyContent: 'flex-end', backgroundColor: '#000000A8' },
  rangeCard: { backgroundColor: colors.surface, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 22, paddingBottom: 32, borderWidth: 1, borderColor: colors.border },
  rangeTitle: { color: colors.text, fontSize: 19, fontWeight: '700' },
  rangeSubtitle: { color: colors.muted, fontSize: 12, marginTop: 6, marginBottom: 16 },
  dateFields: { flexDirection: 'row', gap: 12 },
  dateField: { flex: 1 },
  dateLabel: { color: colors.muted, fontSize: 12, fontWeight: '600', marginBottom: 7 },
  dateInput: { minHeight: 46, borderRadius: 12, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  dateInputSelected: { borderColor: colors.primaryLight },
  dateInputText: { color: colors.text, fontSize: 13, fontWeight: '600' },
  rangeError: { color: colors.danger, fontSize: 12, marginTop: 12 },
  rangeActions: { flexDirection: 'row', gap: 10, marginTop: 18 },
  list: { backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, borderRadius: 16, paddingHorizontal: 13 },
  notice: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, marginTop: 19, paddingHorizontal: 4 },
  noticeText: { flex: 1, color: colors.muted, fontSize: 12, lineHeight: 17 },
  setupButton: { marginTop: 12 },
});

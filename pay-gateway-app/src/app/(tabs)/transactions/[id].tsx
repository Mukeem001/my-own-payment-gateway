import { router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useCallback } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { ApiErrorState, CustomHeader, LoadingIndicator, StatusBadge } from '@/components/fintech-ui';
import { colors, spacing } from '@/constants/design';
import { api } from '@/services/api';
import { useApiResource } from '@/hooks/use-api-resource';
import { useSmsPayments } from '@/hooks/use-sms-payments';
import { toSmsTransaction } from '@/utils/sms-transaction';

export default function TransactionDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { alerts } = useSmsPayments();
  const loadTransaction = useCallback(() => api.transaction(id), [id]);
  const { data: savedTransaction, loading, error, refresh } = useApiResource(loadTransaction);
  const localTransaction = alerts.map(toSmsTransaction).find((item) => item.id === id);
  const requestedTransaction = savedTransaction ?? localTransaction;
  const transaction = requestedTransaction?.direction === 'credit' ? requestedTransaction : undefined;
  const isSample = transaction?.origin === 'sample';

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView contentContainerStyle={styles.content}>
        <CustomHeader title="Payment details" onBack={() => router.back()} />
        {loading && !localTransaction ? <LoadingIndicator label="Loading transaction details…" /> : null}
        {error && !localTransaction ? <ApiErrorState message={error} onRetry={refresh} /> : null}
        {transaction ? (
          <>
            <View style={styles.amountCard}>
              <View style={styles.successIcon}><Ionicons name="arrow-down" size={22} color={colors.success} /></View>
              <Text style={styles.amountLabel}>Credit received</Text>
              <Text style={styles.amount}>₹{transaction.amount.toLocaleString('en-IN')}</Text>
              <StatusBadge status={transaction.status} isSample={isSample} />
              <Text style={styles.demo}>{isSample ? 'SAMPLE TRANSACTION' : 'SMS ALERT · UNVERIFIED'}</Text>
            </View>
            <View style={styles.details}>
              <Text style={styles.sectionTitle}>Transaction information</Text>
              <InfoRow label="Transaction ID" value={transaction.id} />
              <InfoRow label="Reference" value={transaction.reference} />
              <InfoRow label="Date & time" value={transaction.date} />
              <InfoRow label="Payment source" value={transaction.source} />
              <InfoRow label="From / to" value={transaction.name} />
              <InfoRow label="Description" value={transaction.note} />
            </View>
            <View style={styles.verification}>
              <View style={styles.verifyIcon}><Ionicons name="shield-checkmark-outline" size={19} color={colors.success} /></View>
              <View style={styles.verifyCopy}>
                <Text style={styles.verifyTitle}>{isSample ? 'Demo status · not a real payment' : 'Not independently verified'}</Text>
                <Text style={styles.verifyText}>{isSample ? 'This sample record is for interface demonstration only. It does not confirm that money was sent or received.' : 'An SMS notification is not proof of payment. This entry contains limited parsed metadata only.'}</Text>
              </View>
            </View>
            <View style={styles.sync}>
              <Ionicons name="cloud-offline-outline" size={17} color={colors.warning} />
              <Text style={styles.syncText}>
                {isSample
                  ? 'Sample record · no server sync'
                  : 'Parsed metadata saved to your account · message text not uploaded'}
              </Text>
            </View>
          </>
        ) : (
          <View style={styles.notFound}>
            <Ionicons name="alert-circle-outline" size={32} color={colors.warning} />
            <Text style={styles.notFoundTitle}>{requestedTransaction ? 'Credit transactions only' : 'Transaction not found'}</Text>
            <Text style={styles.verifyText}>
              {requestedTransaction
                ? 'Only credit transactions are available in the app.'
                : 'This item may no longer be available in your account.'}
            </Text>
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.infoRow}>
      <Text style={styles.infoLabel}>{label}</Text>
      <Text style={styles.infoValue}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.lg, paddingTop: spacing.md, paddingBottom: 30 },
  amountCard: { alignItems: 'center', backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, borderRadius: 18, padding: 24, marginBottom: 17 },
  successIcon: { width: 50, height: 50, borderRadius: 16, backgroundColor: colors.successTint, alignItems: 'center', justifyContent: 'center', marginBottom: 12 },
  amountLabel: { color: colors.muted, fontSize: 12 },
  amount: { color: colors.text, fontSize: 32, fontWeight: '800', marginVertical: 10 },
  demo: { color: colors.faint, fontSize: 10, letterSpacing: 1, fontWeight: '700', marginTop: 15 },
  details: { backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, borderRadius: 16, paddingHorizontal: 16, paddingTop: 17, marginBottom: 15 },
  sectionTitle: { color: colors.text, fontSize: 15, fontWeight: '700', marginBottom: 5 },
  infoRow: { minHeight: 49, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 14 },
  infoLabel: { color: colors.muted, fontSize: 12 },
  infoValue: { color: colors.text, fontSize: 12, fontWeight: '600', flexShrink: 1, textAlign: 'right' },
  verification: { borderRadius: 15, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, padding: 15, flexDirection: 'row', gap: 11 },
  verifyIcon: { width: 34, height: 34, borderRadius: 11, backgroundColor: colors.primaryTint, alignItems: 'center', justifyContent: 'center' },
  verifyCopy: { flex: 1 },
  verifyTitle: { color: colors.text, fontSize: 12, fontWeight: '700' },
  verifyText: { color: colors.muted, fontSize: 12, lineHeight: 17, marginTop: 5 },
  sync: { flexDirection: 'row', gap: 8, alignItems: 'center', padding: 15 },
  syncText: { color: colors.muted, fontSize: 12 },
  notFound: { backgroundColor: colors.card, borderRadius: 20, padding: 25, alignItems: 'center', gap: 9 },
  notFoundTitle: { color: colors.text, fontWeight: '700', fontSize: 16 },
});

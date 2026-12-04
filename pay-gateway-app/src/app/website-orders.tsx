import { useCallback, useRef, useState } from 'react';
import { Alert, AppState, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import {
  ApiErrorState,
  CustomHeader,
  EmptyState,
  LoadingIndicator,
} from '@/components/fintech-ui';
import { colors, spacing } from '@/constants/design';
import { useApiResource } from '@/hooks/use-api-resource';
import { api } from '@/services/api';
import type { PaymentOrder } from '@/types/payment';

const formatAmount = (amount: number) =>
  `₹${amount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

function statusLabel(order: PaymentOrder) {
  const { status, confirmationMethod } = order;
  if (status === 'sms_candidate') return 'ALERT MATCH · UNVERIFIED';
  if (status === 'merchant_confirmed') {
    return confirmationMethod === 'sms_alert_auto' ? 'PAID · AUTO MATCH' : 'PAID · MANUALLY CONFIRMED';
  }
  if (status === 'expired') return 'EXPIRED';
  return 'AWAITING PAYMENT';
}

function statusColor(status: PaymentOrder['status']) {
  return status === 'sms_candidate'
    ? colors.warning
    : status === 'merchant_confirmed'
      ? colors.success
    : status === 'expired'
      ? colors.faint
      : colors.primaryLight;
}

function statusDescription(order: PaymentOrder) {
  const { status, confirmationMethod } = order;
  if (status === 'sms_candidate') {
    return 'An incoming alert matched this amount. Verify the payment in your bank/UPI account; this is not confirmed paid.';
  }
  if (status === 'merchant_confirmed') {
    return confirmationMethod === 'sms_alert_auto'
      ? 'Auto-confirmed from an incoming alert for testing. Incoming alerts can be spoofed or delayed and are not bank/provider verification.'
      : 'You manually confirmed this payment after checking your bank/UPI account.';
  }
  if (status === 'expired') {
    return 'The order matching window has ended.';
  }
  return 'Waiting for a matching payment alert. Status refreshes while this screen is open.';
}

export default function WebsiteOrdersScreen() {
  const { data: orders, setData, loading, error, refresh } = useApiResource(api.websiteOrders);
  const { data: settings, loading: settingsLoading, error: settingsError, refresh: refreshSettings } = useApiResource(api.settings);
  const [refreshing, setRefreshing] = useState(false);
  const [refreshError, setRefreshError] = useState('');
  const [confirmingOrderId, setConfirmingOrderId] = useState<string | null>(null);
  const refreshInProgress = useRef(false);
  const websiteOrders = orders ?? [];
  const manualApprovalEnabled = settings?.websiteOrderManualApproval === true;

  const refreshOrdersQuietly = useCallback(async (showIndicator = false) => {
    if (refreshInProgress.current) return;
    refreshInProgress.current = true;
    if (showIndicator) setRefreshing(true);
    try {
      setData(await api.websiteOrders());
      setRefreshError('');
    } catch (cause) {
      setRefreshError(cause instanceof Error ? cause.message : 'Could not refresh website orders.');
    } finally {
      refreshInProgress.current = false;
      if (showIndicator) setRefreshing(false);
    }
  }, [setData]);

  const confirmWebsitePayment = useCallback((order: PaymentOrder) => {
    Alert.alert(
      'Confirm payment received?',
      `Only confirm after verifying that ${formatAmount(order.amount)} was credited in your bank/UPI account. This marks the website order paid.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'I verified payment',
          onPress: () => {
            void (async () => {
              setConfirmingOrderId(order.id);
              try {
                const confirmedOrder = await api.confirmWebsiteOrder(order.id);
                setData((current) => current?.map((item) =>
                  item.id === confirmedOrder.id ? confirmedOrder : item,
                ) ?? current);
                Alert.alert('Payment confirmed', 'The buyer will be sent to the order confirmation page.');
              } catch (cause) {
                Alert.alert(
                  'Could not confirm payment',
                  cause instanceof Error ? cause.message : 'Please refresh and try again.',
                );
              } finally {
                setConfirmingOrderId(null);
              }
            })();
          },
        },
      ],
    );
  }, [setData]);

  useFocusEffect(useCallback(() => {
    void refreshOrdersQuietly();
    const interval = setInterval(() => {
      if (AppState.currentState === 'active') void refreshOrdersQuietly();
    }, 5000);
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void refreshOrdersQuietly();
    });
    return () => {
      clearInterval(interval);
      subscription.remove();
    };
  }, [refreshOrdersQuietly]));

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={(
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => { void refreshOrdersQuietly(true); }}
            colors={[colors.primaryLight]}
            tintColor={colors.primaryLight}
            progressBackgroundColor={colors.card}
          />
        )}
      >
        <CustomHeader
          title="Website orders"
          subtitle="Checkout orders and matching status"
          onBack={() => router.back()}
          right={(
            <Pressable
              onPress={() => { void refreshOrdersQuietly(true); }}
              style={styles.refreshButton}
              accessibilityRole="button"
              accessibilityLabel="Refresh website orders"
            >
              <Ionicons name="refresh-outline" size={19} color={colors.primaryLight} />
            </Pressable>
          )}
        />

        <View style={styles.disclosure}>
          <Ionicons name="shield-checkmark-outline" size={18} color={colors.primaryLight} />
          <Text style={styles.disclosureText}>
            Website orders are separate from app-created QR orders. Auto approval uses incoming alerts, not bank verification. Manual confirmation is available only when enabled in Settings.
          </Text>
        </View>

        {loading ? <LoadingIndicator label="Loading website orders…" /> : null}
        {error ? <ApiErrorState message={error} onRetry={refresh} /> : null}
        {settingsLoading ? <LoadingIndicator label="Loading approval settings…" /> : null}
        {settingsError ? <ApiErrorState message={settingsError} onRetry={refreshSettings} /> : null}
        {refreshError ? (
          <Text style={styles.error}>
            {refreshError} <Text onPress={() => { void refreshOrdersQuietly(true); }} style={styles.retry}>Retry</Text>
          </Text>
        ) : null}

        {!loading && !error && websiteOrders.length === 0 ? (
          <EmptyState
            title="No website orders yet"
            description="Orders created through the website checkout API will appear here."
            icon="globe-outline"
          />
        ) : null}

        {websiteOrders.map((order) => {
          const color = statusColor(order.status);
          return (
            <View key={order.id} style={styles.orderCard}>
              <View style={styles.orderHeader}>
                <View style={[styles.orderIcon, { backgroundColor: `${color}1A` }]}>
                  <Ionicons
                    name={order.status === 'sms_candidate'
                      ? 'alert-circle-outline'
                      : order.status === 'merchant_confirmed'
                        ? 'checkmark-circle-outline'
                        : 'globe-outline'}
                    size={19}
                    color={color}
                  />
                </View>
                <View style={styles.orderIdentity}>
                  <Text style={styles.merchantOrderId} numberOfLines={1}>
                    {order.merchantOrderId ?? 'Website checkout'}
                  </Text>
                  <Text style={styles.referenceId}>{order.referenceId}</Text>
                </View>
                <Text style={[styles.status, { color }]}>{statusLabel(order)}</Text>
              </View>

              <View style={styles.amountRow}>
                <Text style={styles.amountLabel}>Payable amount</Text>
                <Text style={styles.amount}>{formatAmount(order.amount)}</Text>
              </View>
              {order.baseAmount !== undefined ? (
                <View style={styles.amountDetails}>
                  <Text style={styles.detailText}>Original total: {formatAmount(order.baseAmount)}</Text>
                  {order.adjustment !== undefined ? (
                    <Text style={styles.detailText}>Unique amount adjustment: +{formatAmount(order.adjustment)}</Text>
                  ) : null}
                </View>
              ) : null}

              <Text style={styles.statusDescription}>{statusDescription(order)}</Text>
              <Text style={styles.expiry}>
                {order.status === 'pending'
                  ? `Matching window ends ${new Date(order.expiresAt).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })}`
                  : order.status === 'merchant_confirmed' && order.confirmedAt
                    ? `Confirmed ${new Date(order.confirmedAt).toLocaleString('en-IN')}`
                  : `Created ${new Date(order.createdAt).toLocaleString('en-IN')}`}
              </Text>
              {order.status === 'sms_candidate' && manualApprovalEnabled ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Confirm payment received for ${formatAmount(order.amount)}`}
                  disabled={confirmingOrderId === order.id}
                  onPress={() => confirmWebsitePayment(order)}
                  style={[styles.confirmButton, confirmingOrderId === order.id && styles.confirmButtonDisabled]}
                >
                  <Ionicons name="checkmark-circle-outline" size={18} color={colors.card} />
                  <Text style={styles.confirmButtonText}>
                    {confirmingOrderId === order.id ? 'Confirming…' : 'Confirm payment received'}
                  </Text>
                </Pressable>
              ) : null}
            </View>
          );
        })}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.lg, paddingTop: spacing.md, paddingBottom: 30, flexGrow: 1 },
  refreshButton: { width: 40, height: 40, borderRadius: 12, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
  disclosure: { flexDirection: 'row', alignItems: 'flex-start', gap: 9, backgroundColor: colors.primaryTint, borderRadius: 14, padding: 14, marginBottom: 16 },
  disclosureText: { flex: 1, color: colors.muted, fontSize: 12, lineHeight: 18 },
  error: { color: colors.danger, fontSize: 12, lineHeight: 18, marginBottom: 12 },
  retry: { color: colors.primaryLight, fontWeight: '700' },
  confirmButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 44, marginTop: 14, paddingHorizontal: 12, borderRadius: 12, backgroundColor: colors.success },
  confirmButtonDisabled: { opacity: 0.6 },
  confirmButtonText: { color: colors.card, fontSize: 12, fontWeight: '700' },
  orderCard: { backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, borderRadius: 16, padding: 15, marginBottom: 12 },
  orderHeader: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  orderIcon: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  orderIdentity: { flex: 1 },
  merchantOrderId: { color: colors.text, fontSize: 13, fontWeight: '700' },
  referenceId: { color: colors.faint, fontSize: 10, marginTop: 4 },
  status: { maxWidth: 115, fontSize: 9, fontWeight: '800', textAlign: 'right' },
  amountRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 16 },
  amountLabel: { color: colors.muted, fontSize: 12 },
  amount: { color: colors.text, fontSize: 20, fontWeight: '800' },
  amountDetails: { marginTop: 7, gap: 4 },
  detailText: { color: colors.muted, fontSize: 11 },
  statusDescription: { color: colors.muted, fontSize: 11, lineHeight: 17, marginTop: 12 },
  expiry: { color: colors.faint, fontSize: 10, marginTop: 8 },
});

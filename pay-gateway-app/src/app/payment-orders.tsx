import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, AppState, Image, Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import {
  ApiErrorState,
  CustomButton,
  CustomHeader,
  CustomInput,
  LoadMoreButton,
  LoadingIndicator,
  TRANSACTION_PAGE_SIZE,
} from '@/components/fintech-ui';
import { colors, spacing } from '@/constants/design';
import { usePaginatedApiResource } from '@/hooks/use-api-resource';
import { api } from '@/services/api';
import type { PaymentOrder } from '@/types/payment';

const formatAmount = (amount: number) =>
  `₹${amount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

function orderStatusLabel(order: PaymentOrder) {
  if (order.status === 'sms_candidate') return 'ALERT MATCH · UNVERIFIED';
  if (order.status === 'expired') return 'EXPIRED';
  return 'AWAITING PAYMENT';
}

export default function PaymentOrdersScreen() {
  const {
    data: orders,
    loading,
    loadingMore,
    error,
    hasMore,
    loadMore,
    refresh,
  } = usePaginatedApiResource(api.paymentOrders, TRANSACTION_PAGE_SIZE);
  const [amount, setAmount] = useState('');
  const [selectedOrder, setSelectedOrder] = useState<PaymentOrder | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [actionError, setActionError] = useState('');
  const orderRefreshInProgress = useRef(false);
  const hasPendingOrders = (orders ?? []).some((order) => order.status === 'pending');

  const refreshOrdersQuietly = useCallback(async () => {
    if (orderRefreshInProgress.current) return;
    orderRefreshInProgress.current = true;
    try {
      await refresh();
    } finally {
      orderRefreshInProgress.current = false;
    }
  }, [refresh]);

  useFocusEffect(useCallback(() => {
    if (!hasPendingOrders) return;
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
  }, [hasPendingOrders, refreshOrdersQuietly]));

  useEffect(() => {
    if (!selectedOrder) return;
    const latestOrder = orders?.find((order) => order.id === selectedOrder.id);
    if (!latestOrder || latestOrder.status === selectedOrder.status) return;
    let active = true;
    void api.paymentOrder(latestOrder.id)
      .then((updatedOrder) => {
        if (active) setSelectedOrder(updatedOrder);
      })
      .catch((loadError: unknown) => {
        if (active) {
          setActionError(loadError instanceof Error ? loadError.message : 'Could not refresh this payment order.');
        }
      });
    return () => { active = false; };
  }, [orders, selectedOrder]);

  const createOrder = async () => {
    const parsedAmount = Number(amount);
    if (!Number.isFinite(parsedAmount) || parsedAmount < 1 || parsedAmount > 1_000_000) {
      setActionError('Enter an amount between ₹1 and ₹1,000,000.');
      return;
    }
    if (Math.abs(parsedAmount * 100 - Math.round(parsedAmount * 100)) > 0.000001) {
      setActionError('Amount can have at most 2 decimal places.');
      return;
    }
    setSubmitting(true);
    setActionError('');
    try {
      const created = await api.createPaymentOrder(parsedAmount);
      setSelectedOrder(created);
      setAmount('');
    } catch (createError) {
      setActionError(createError instanceof Error ? createError.message : 'Could not create the payment order.');
    } finally {
      setSubmitting(false);
    }
  };

  const openUpiApp = async () => {
    const upiUri = selectedOrder?.upiUri;
    if (!upiUri || !upiUri.toLowerCase().startsWith('upi://pay?')) {
      Alert.alert('Payment link unavailable', 'A valid UPI payment link is not available for this order.');
      return;
    }

    try {
      await Linking.openURL(upiUri);
    } catch {
      Alert.alert(
        'Could not open a UPI app',
        'Install or enable a UPI app, or scan this QR with another device.',
      );
    }
  };

  const openOrder = async (order: PaymentOrder) => {
    setDetailLoading(true);
    setActionError('');
    try {
      setSelectedOrder(await api.paymentOrder(order.id));
    } catch (openError) {
      setActionError(openError instanceof Error ? openError.message : 'Could not load this payment order.');
    } finally {
      setDetailLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <CustomHeader
          title="Create UPI QR"
          subtitle="Collect a payment to your merchant UPI ID"
          onBack={() => router.back()}
        />

        <View style={styles.disclosure}>
          <Ionicons name="shield-checkmark-outline" size={18} color={colors.primaryLight} />
          <Text style={styles.disclosureText}>
            QR payments go directly through the payer’s UPI app and bank. This app does not verify settlement.
            An SMS or notification amount match is only a candidate, never proof that an order is paid.
            Your UPI app or bank may still decline a payment; this app cannot bypass their security checks.
          </Text>
        </View>

        <View style={styles.formCard}>
          <Text style={styles.sectionTitle}>New order</Text>
          <Text style={styles.helper}>
            Enter the exact order total. Each active order amount stays unique for 10 minutes so a synced credit can be matched unambiguously.
          </Text>
          <CustomInput
            label="Amount (INR)"
            value={amount}
            onChangeText={setAmount}
            placeholder="e.g. 249.50"
            keyboardType="decimal-pad"
            maxLength={10}
            returnKeyType="done"
          />
          <CustomButton
            title={submitting ? 'Creating QR…' : 'Create order and QR'}
            icon="qr-code-outline"
            disabled={submitting || detailLoading}
            onPress={() => { void createOrder(); }}
          />
          {actionError ? <Text style={styles.error}>{actionError}</Text> : null}
        </View>

        {selectedOrder ? (
          <View style={styles.qrCard}>
            <Text style={styles.sectionTitle}>Order {selectedOrder.referenceId}</Text>
            <Text style={styles.amount}>{formatAmount(selectedOrder.amount)}</Text>
            {selectedOrder.qrCodeDataUrl ? (
              <Image
                source={{ uri: selectedOrder.qrCodeDataUrl }}
                style={styles.qr}
                resizeMode="contain"
                accessibilityLabel={`UPI QR code for ${formatAmount(selectedOrder.amount)}`}
              />
            ) : null}
            {selectedOrder.status === 'pending' && selectedOrder.upiUri ? (
              <CustomButton
                title="Open UPI app to pay"
                icon="open-outline"
                variant="secondary"
                onPress={() => { void openUpiApp(); }}
              />
            ) : null}
            <Text style={styles.status}>{orderStatusLabel(selectedOrder)}</Text>
            <Text style={styles.helper}>
              {selectedOrder.status === 'pending'
                ? `Order matching window ends ${new Date(selectedOrder.expiresAt).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })}. A shared UPI QR cannot be remotely revoked; payments after this time will not auto-match.`
                : selectedOrder.status === 'sms_candidate'
                  ? 'A credit SMS or selected-app notification amount matched. Verify directly in your bank/UPI account; this order is not confirmed paid.'
                  : 'This order matching window has ended. A saved copy of the UPI QR may still be usable, but payments will not auto-match.'}
            </Text>
          </View>
        ) : null}

        <View style={styles.listHeading}>
          <Text style={styles.sectionTitle}>Recent orders</Text>
          <Pressable onPress={() => { void refresh(); }} accessibilityRole="button" style={styles.refresh}>
            <Ionicons name="refresh-outline" size={18} color={colors.primaryLight} />
            <Text style={styles.refreshText}>Refresh</Text>
          </Pressable>
        </View>
        {(loading && !orders) || detailLoading ? <LoadingIndicator label={detailLoading ? 'Loading order…' : 'Loading orders…'} /> : null}
        {error ? <ApiErrorState message={error} onRetry={refresh} /> : null}
        <View style={styles.orders}>
          {(orders ?? []).map((order) => (
            <Pressable
              key={order.id}
              onPress={() => { void openOrder(order); }}
              style={styles.orderRow}
              accessibilityRole="button"
            >
              <View style={styles.orderIcon}>
                <Ionicons name={order.status === 'sms_candidate' ? 'alert-circle-outline' : 'qr-code-outline'} size={18} color={order.status === 'sms_candidate' ? colors.warning : colors.primaryLight} />
              </View>
              <View style={styles.orderCopy}>
                <Text style={styles.orderAmount}>{formatAmount(order.amount)}</Text>
                <Text style={styles.orderReference}>{order.referenceId}</Text>
              </View>
              <Text style={styles.orderStatus}>{orderStatusLabel(order)}</Text>
            </Pressable>
          ))}
          {!loading && !error && (orders ?? []).length === 0 ? (
            <Text style={styles.empty}>No orders yet. Create an order to generate its UPI QR.</Text>
          ) : null}
        </View>
        <LoadMoreButton
          remaining={0}
          hasMore={hasMore}
          loading={loadingMore}
          onPress={() => { void loadMore(); }}
        />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  content: { paddingHorizontal: spacing.lg, paddingTop: spacing.md, paddingBottom: 30 },
  disclosure: { flexDirection: 'row', alignItems: 'flex-start', gap: 9, backgroundColor: colors.primaryTint, borderRadius: 14, padding: 14, marginBottom: 16 },
  disclosureText: { flex: 1, color: colors.muted, fontSize: 12, lineHeight: 18 },
  formCard: { backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, borderRadius: 16, padding: 16, gap: 12, marginBottom: 20 },
  sectionTitle: { color: colors.text, fontSize: 17, fontWeight: '700' },
  helper: { color: colors.muted, fontSize: 12, lineHeight: 18 },
  error: { color: colors.danger, fontSize: 12, lineHeight: 18 },
  qrCard: { alignItems: 'center', backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, borderRadius: 16, padding: 18, marginBottom: 22 },
  amount: { color: colors.text, fontSize: 26, fontWeight: '800', marginTop: 10 },
  qr: { width: 250, height: 250, marginVertical: 10 },
  status: { color: colors.warning, fontSize: 11, fontWeight: '800', letterSpacing: 0.6, textAlign: 'center' },
  listHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 },
  refresh: { flexDirection: 'row', alignItems: 'center', gap: 4, padding: 6 },
  refreshText: { color: colors.primaryLight, fontSize: 12, fontWeight: '600' },
  orders: { backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, borderRadius: 16, paddingHorizontal: 13 },
  orderRow: { minHeight: 66, flexDirection: 'row', alignItems: 'center', gap: 10, borderBottomWidth: 1, borderBottomColor: colors.border },
  orderIcon: { width: 34, height: 34, borderRadius: 11, backgroundColor: colors.cardRaised, alignItems: 'center', justifyContent: 'center' },
  orderCopy: { flex: 1 },
  orderAmount: { color: colors.text, fontSize: 14, fontWeight: '700' },
  orderReference: { color: colors.faint, fontSize: 10, marginTop: 3 },
  orderStatus: { color: colors.muted, fontSize: 9, fontWeight: '700', maxWidth: 95, textAlign: 'right' },
  empty: { color: colors.muted, fontSize: 12, lineHeight: 18, paddingVertical: 16 },
});

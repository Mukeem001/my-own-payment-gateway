import React from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type TextInputProps,
  type ViewStyle,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors } from '@/constants/design';
import type { Transaction } from '@/types/payment';

export const TRANSACTION_PAGE_SIZE = 10;

export function CustomHeader({
  title,
  subtitle,
  onBack,
  right,
}: {
  title: string;
  subtitle?: string;
  onBack?: () => void;
  right?: React.ReactNode;
}) {
  return (
    <View style={styles.header}>
      {onBack ? (
        <Pressable onPress={onBack} hitSlop={10} style={styles.backButton}>
          <Ionicons name="chevron-back" size={22} color={colors.text} />
        </Pressable>
      ) : null}
      <View style={styles.headerCopy}>
        <Text style={styles.headerTitle}>{title}</Text>
        {subtitle ? <Text style={styles.headerSubtitle}>{subtitle}</Text> : null}
      </View>
      {right}
    </View>
  );
}

export function CustomButton({
  title,
  onPress,
  variant = 'primary',
  icon,
  disabled,
}: {
  title: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'quiet';
  icon?: keyof typeof Ionicons.glyphMap;
  disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        variant === 'primary' ? styles.buttonPrimary : null,
        variant === 'secondary' ? styles.buttonSecondary : null,
        variant === 'quiet' ? styles.buttonQuiet : null,
        pressed ? styles.pressed : null,
        disabled ? styles.disabled : null,
      ]}>
      {icon ? <Ionicons name={icon} size={18} color={variant === 'primary' ? '#fff' : colors.muted} /> : null}
      <Text style={[styles.buttonText, variant !== 'primary' ? styles.buttonTextSecondary : null]}>
        {title}
      </Text>
    </Pressable>
  );
}

export function CustomInput({
  label,
  icon,
  rightIcon,
  onRightIconPress,
  rightIconLabel,
  ...props
}: TextInputProps & {
  label?: string;
  icon?: keyof typeof Ionicons.glyphMap;
  rightIcon?: keyof typeof Ionicons.glyphMap;
  onRightIconPress?: () => void;
  rightIconLabel?: string;
}) {
  return (
    <View style={styles.inputWrap}>
      {label ? <Text style={styles.inputLabel}>{label}</Text> : null}
      <View style={styles.inputBox}>
        {icon ? <Ionicons name={icon} size={18} color={colors.muted} /> : null}
        <TextInput
          placeholderTextColor={colors.faint}
          style={styles.input}
          autoCapitalize="none"
          {...props}
        />
        {rightIcon && onRightIconPress ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={rightIconLabel}
            hitSlop={8}
            onPress={onRightIconPress}>
            <Ionicons name={rightIcon} size={19} color={colors.muted} />
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

export function SearchBar({
  value,
  onChangeText,
  placeholder = 'Search transactions',
}: {
  value: string;
  onChangeText: (value: string) => void;
  placeholder?: string;
}) {
  return (
    <View style={styles.search}>
      <Ionicons name="search-outline" size={18} color={colors.muted} />
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.faint}
        style={styles.searchInput}
      />
      {value ? (
        <Pressable onPress={() => onChangeText('')}>
          <Ionicons name="close-circle" size={18} color={colors.faint} />
        </Pressable>
      ) : null}
    </View>
  );
}

export function LoadMoreButton({
  remaining,
  hasMore = false,
  loading = false,
  onPress,
}: {
  remaining: number;
  hasMore?: boolean;
  loading?: boolean;
  onPress: () => void;
}) {
  if (remaining <= 0 && !hasMore) return null;

  return (
    <Pressable
      onPress={onPress}
      disabled={loading}
      style={[styles.loadMore, loading ? styles.disabled : null]}
      accessibilityRole="button"
    >
      {loading
        ? <ActivityIndicator size="small" color={colors.primaryLight} />
        : <Ionicons name="chevron-down-circle-outline" size={18} color={colors.primaryLight} />}
      <Text style={styles.loadMoreText}>{loading ? 'Loading…' : 'Load more'}</Text>
      {!loading && remaining > 0
        ? <Text style={styles.loadMoreCount}>{remaining} remaining</Text>
        : null}
    </Pressable>
  );
}

export function StatusBadge({
  status,
  isSample = false,
}: {
  status: Transaction['status'];
  isSample?: boolean;
}) {
  const statusLabel = status === 'verified'
    ? 'Verified'
    : status === 'pending'
      ? 'Pending'
      : status === 'unverified'
        ? 'SMS · Unverified'
        : 'Failed';
  const color = status === 'verified'
    ? colors.success
    : status === 'pending' || status === 'unverified'
      ? colors.warning
      : colors.danger;
  return (
    <View style={[styles.badge, { backgroundColor: `${color}14` }]}>
      <View style={[styles.badgeDot, { backgroundColor: color }]} />
      <Text style={[styles.badgeText, { color }]}>{isSample ? `Demo · ${statusLabel}` : statusLabel}</Text>
    </View>
  );
}

export function BalanceCard({
  amount,
  label,
  badge = 'SAMPLE',
  helperText = 'Sample figures · no live account connected',
  style,
}: {
  amount: string;
  label: string;
  badge?: string | null;
  helperText?: string;
  style?: ViewStyle;
}) {
  return (
    <View style={[styles.balanceCard, style]}>
      <View style={styles.balanceTop}>
        <Text style={styles.balanceLabel}>{label}</Text>
        {badge ? <View style={styles.demoPill}><Text style={styles.demoPillText}>{badge}</Text></View> : null}
      </View>
      <Text style={styles.balanceAmount}>{amount}</Text>
      <View style={styles.balanceMark}>
        <Ionicons name="information-circle-outline" size={16} color="#D8E9F3" />
        <Text style={styles.balanceMarkText}>{helperText}</Text>
      </View>
    </View>
  );
}

export function StatisticsCard({
  label,
  value,
  icon,
  color = colors.primaryLight,
}: {
  label: string;
  value: string;
  icon: keyof typeof Ionicons.glyphMap;
  color?: string;
}) {
  return (
    <View style={styles.statCard}>
      <View style={[styles.statIcon, { backgroundColor: `${color}14` }]}>
        <Ionicons name={icon} size={18} color={color} />
      </View>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

export function TransactionCard({
  item,
  onPress,
}: {
  item: Transaction;
  onPress: () => void;
}) {
  if (item.direction !== 'credit') return null;

  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.transaction, pressed && styles.pressed]}>
      <View style={[styles.transactionIcon, { backgroundColor: colors.successTint }]}>
        <Ionicons name="arrow-down" size={18} color={colors.success} />
      </View>
      <View style={styles.transactionMain}>
        <Text style={styles.transactionName}>{item.name}</Text>
        <Text style={styles.transactionMeta}>{item.source} · {item.date}</Text>
      </View>
      <View style={styles.transactionAmountWrap}>
        <Text style={[styles.transactionAmount, { color: colors.success }]}>
          +₹{item.amount.toLocaleString('en-IN')}
        </Text>
        <StatusBadge status={item.status} isSample={item.origin === 'sample'} />
      </View>
    </Pressable>
  );
}

export function EmptyState({
  title,
  description,
  icon = 'file-tray-outline',
}: {
  title: string;
  description: string;
  icon?: keyof typeof Ionicons.glyphMap;
}) {
  return (
    <View style={styles.empty}>
      <View style={styles.emptyIcon}><Ionicons name={icon} size={25} color={colors.primaryLight} /></View>
      <Text style={styles.emptyTitle}>{title}</Text>
      <Text style={styles.emptyText}>{description}</Text>
    </View>
  );
}

export function LoadingIndicator({ label = 'Loading secure data…' }: { label?: string }) {
  return (
    <View style={styles.loading}>
      <ActivityIndicator size="small" color={colors.primaryLight} />
      <Text style={styles.loadingText}>{label}</Text>
    </View>
  );
}

export function LoadingSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <View style={styles.skeletonCard} accessibilityLabel="Loading content">
      {Array.from({ length: rows }, (_, index) => (
        <View key={index} style={styles.skeletonRow}>
          <View style={styles.skeletonIcon} />
          <View style={styles.skeletonCopy}>
            <View style={[styles.skeletonLine, styles.skeletonLong]} />
            <View style={[styles.skeletonLine, styles.skeletonShort]} />
          </View>
        </View>
      ))}
    </View>
  );
}

export function BottomNavigation() {
  const insets = useSafeAreaInsets();

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.faint,
        tabBarLabelStyle: { fontSize: 10, fontWeight: '600', marginTop: 3 },
        tabBarItemStyle: { paddingVertical: 0 },
        tabBarStyle: {
          height: 64 + insets.bottom,
          paddingTop: 5,
          paddingBottom: Math.max(insets.bottom, 8),
          backgroundColor: colors.surface,
          borderTopColor: colors.border,
          borderTopWidth: StyleSheet.hairlineWidth,
          elevation: 5,
          shadowColor: colors.text,
          shadowOpacity: 0.06,
          shadowRadius: 8,
          shadowOffset: { width: 0, height: -3 },
        },
      }}>
      <Tabs.Screen
        name="index"
        options={{
          title: 'Home',
          tabBarIcon: ({ size, focused }) => <TabBarIcon active={focused} size={size} name={focused ? 'home' : 'home-outline'} />,
        }}
      />
      <Tabs.Screen
        name="transactions"
        options={{
          title: 'Transactions',
          tabBarIcon: ({ size, focused }) => <TabBarIcon active={focused} size={size} name={focused ? 'receipt' : 'receipt-outline'} />,
        }}
      />
      <Tabs.Screen
        name="monitor"
        options={{
          title: 'Monitor',
          tabBarIcon: ({ size, focused }) => (
            <TabBarIcon
              active={focused}
              size={size}
              name={focused ? 'chatbubble-ellipses' : 'chatbubble-ellipses-outline'}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="wallet"
        options={{
          title: 'Wallet',
          tabBarIcon: ({ size, focused }) => <TabBarIcon active={focused} size={size} name={focused ? 'wallet' : 'wallet-outline'} />,
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: 'Profile',
          tabBarIcon: ({ size, focused }) => (
            <TabBarIcon
              active={focused}
              size={size}
              name={focused ? 'person-circle' : 'person-circle-outline'}
            />
          ),
        }}
      />
    </Tabs>
  );
}

function TabBarIcon({
  active,
  name,
  size,
}: {
  active: boolean;
  name: keyof typeof Ionicons.glyphMap;
  size: number;
}) {
  return (
    <View style={[styles.tabIcon, active && styles.tabIconActive]}>
      <Ionicons name={name} size={size} color={active ? colors.primary : colors.faint} />
    </View>
  );
}

export function FilterModal({
  visible,
  selected,
  onClose,
  onSelect,
}: {
  visible: boolean;
  selected: string;
  onClose: () => void;
  onSelect: (value: string) => void;
}) {
  const options = [
    'All',
    'SMS detected',
    'Verified',
    'Pending',
    'Failed',
    'Today',
    'Yesterday',
    'Custom range',
    'Last 7 days',
    'Last 30 days',
  ];
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.modalScrim} onPress={onClose}>
        <Pressable style={styles.modalCard} onPress={(event) => event.stopPropagation()}>
          <Text style={styles.modalTitle}>Filter transactions</Text>
          <Text style={styles.modalSubtitle}>Choose type, verification status, or date range.</Text>
          {options.map((option) => (
            <Pressable
              key={option}
              onPress={() => onSelect(option)}
              style={[styles.modalOption, selected === option && styles.modalOptionSelected]}>
              <Text style={[styles.modalOptionText, selected === option && styles.modalOptionTextSelected]}>{option}</Text>
              {selected === option ? <Ionicons name="checkmark-circle" size={19} color={colors.primaryLight} /> : null}
            </Pressable>
          ))}
          <CustomButton title="Done" onPress={onClose} />
        </Pressable>
      </Pressable>
    </Modal>
  );
}

export function ApiErrorState({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <View style={styles.apiError}>
      <Ionicons name="cloud-offline-outline" size={22} color={colors.danger} />
      <Text style={styles.apiErrorText}>{message}</Text>
      <CustomButton title="Try again" onPress={onRetry} variant="secondary" />
    </View>
  );
}

const styles = StyleSheet.create({
  tabIcon: { width: 42, height: 30, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  tabIconActive: { backgroundColor: colors.primaryTint },
  header: { flexDirection: 'row', alignItems: 'center', marginBottom: 22, minHeight: 44 },
  backButton: { width: 40, height: 40, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.card, marginRight: 12 },
  headerCopy: { flex: 1 },
  headerTitle: { color: colors.text, fontSize: 23, fontWeight: '700', letterSpacing: -0.4 },
  headerSubtitle: { color: colors.muted, fontSize: 13, marginTop: 4 },
  button: { minHeight: 50, borderRadius: 13, paddingHorizontal: 18, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 9 },
  buttonPrimary: { backgroundColor: colors.primary },
  buttonSecondary: { backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border },
  buttonQuiet: { backgroundColor: 'transparent' },
  buttonText: { color: colors.text, fontSize: 15, fontWeight: '700' },
  buttonTextSecondary: { color: colors.muted },
  pressed: { opacity: 0.78 },
  disabled: { opacity: 0.5 },
  loadMore: { minHeight: 46, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, marginTop: 10, borderRadius: 13, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border },
  loadMoreText: { color: colors.primaryLight, fontSize: 13, fontWeight: '700' },
  loadMoreCount: { color: colors.faint, fontSize: 11 },
  inputWrap: { marginBottom: 16 },
  inputLabel: { color: colors.muted, fontSize: 13, fontWeight: '600', marginBottom: 8 },
  inputBox: { minHeight: 52, borderRadius: 14, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 10 },
  input: { flex: 1, color: colors.text, fontSize: 15, paddingVertical: 12 },
  search: { height: 48, borderRadius: 14, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 10 },
  searchInput: { flex: 1, color: colors.text, fontSize: 14, paddingVertical: 10 },
  badge: { alignSelf: 'flex-start', borderRadius: 20, paddingHorizontal: 8, paddingVertical: 4, flexDirection: 'row', alignItems: 'center', gap: 5 },
  badgeDot: { width: 5, height: 5, borderRadius: 3 },
  badgeText: { fontSize: 10, fontWeight: '700' },
  balanceCard: { backgroundColor: colors.primary, borderRadius: 18, padding: 21, marginBottom: 23 },
  balanceTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  balanceLabel: { color: '#E2EDF3', fontSize: 13, fontWeight: '500' },
  demoPill: { backgroundColor: '#FFFFFF1F', borderRadius: 7, paddingHorizontal: 9, paddingVertical: 5 },
  demoPillText: { color: '#FFFFFF', fontSize: 10, fontWeight: '800', letterSpacing: 0.8 },
  balanceAmount: { color: '#FFFFFF', fontSize: 33, fontWeight: '700', letterSpacing: -0.6, marginTop: 12 },
  balanceMark: { borderTopWidth: 1, borderTopColor: '#FFFFFF30', paddingTop: 13, marginTop: 17, flexDirection: 'row', alignItems: 'center', gap: 7 },
  balanceMarkText: { color: '#E2EDF3', fontSize: 12 },
  statCard: { width: '48%', backgroundColor: colors.card, borderRadius: 16, padding: 15, marginBottom: 12, borderWidth: 1, borderColor: colors.border },
  statIcon: { width: 34, height: 34, borderRadius: 11, alignItems: 'center', justifyContent: 'center', marginBottom: 12 },
  statValue: { color: colors.text, fontSize: 19, fontWeight: '700' },
  statLabel: { color: colors.muted, fontSize: 12, marginTop: 5 },
  transaction: { flexDirection: 'row', alignItems: 'center', gap: 11, paddingVertical: 14, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  transactionIcon: { width: 40, height: 40, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  transactionMain: { flex: 1 },
  transactionName: { color: colors.text, fontSize: 13, fontWeight: '600' },
  transactionMeta: { color: colors.muted, fontSize: 11, marginTop: 5 },
  transactionAmountWrap: { alignItems: 'flex-end', gap: 5 },
  transactionAmount: { fontSize: 13, fontWeight: '700' },
  empty: { alignItems: 'center', backgroundColor: colors.card, borderRadius: 20, padding: 26 },
  emptyIcon: { width: 54, height: 54, borderRadius: 18, backgroundColor: colors.primaryTint, alignItems: 'center', justifyContent: 'center', marginBottom: 13 },
  emptyTitle: { color: colors.text, fontSize: 15, fontWeight: '700' },
  emptyText: { color: colors.muted, fontSize: 12, lineHeight: 18, textAlign: 'center', marginTop: 7 },
  loading: { padding: 18, alignItems: 'center', flexDirection: 'row', justifyContent: 'center', gap: 10 },
  loadingText: { color: colors.muted, fontSize: 13 },
  apiError: { alignItems: 'center', gap: 12, padding: 18, backgroundColor: colors.card, borderRadius: 16 },
  apiErrorText: { color: colors.muted, fontSize: 12, lineHeight: 18, textAlign: 'center' },
  skeletonCard: { backgroundColor: colors.card, borderRadius: 18, paddingHorizontal: 15 },
  skeletonRow: { minHeight: 66, flexDirection: 'row', alignItems: 'center', gap: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  skeletonIcon: { width: 39, height: 39, borderRadius: 14, backgroundColor: colors.cardRaised },
  skeletonCopy: { flex: 1, gap: 8 },
  skeletonLine: { height: 9, borderRadius: 5, backgroundColor: colors.cardRaised },
  skeletonLong: { width: '66%' },
  skeletonShort: { width: '42%' },
  modalScrim: { flex: 1, backgroundColor: '#000000A8', justifyContent: 'flex-end' },
  modalCard: { backgroundColor: colors.surface, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 22, paddingBottom: 32, borderWidth: 1, borderColor: colors.border },
  modalTitle: { color: colors.text, fontSize: 19, fontWeight: '700' },
  modalSubtitle: { color: colors.muted, fontSize: 12, marginTop: 6, marginBottom: 14 },
  modalOption: { height: 45, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border, alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between' },
  modalOptionSelected: { backgroundColor: colors.primaryTint },
  modalOptionText: { color: colors.muted, fontSize: 14 },
  modalOptionTextSelected: { color: colors.text, fontWeight: '600' },
});

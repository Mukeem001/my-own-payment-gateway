export type TransactionStatus = 'verified' | 'pending' | 'failed' | 'unverified';
export type TransactionDirection = 'credit' | 'debit';

export type Transaction = {
  id: string;
  sourceId?: string;
  origin?: 'sample' | 'sms' | 'notification' | 'provider';
  sourcePackage?: string;
  reference: string;
  amount: number;
  direction: TransactionDirection;
  status: TransactionStatus;
  source: string;
  name: string;
  date: string;
  occurredAt?: string;
  ageDays?: number;
  note: string;
};

export type AppNotification = {
  id: string;
  title: string;
  description: string;
  time: string;
  kind: 'verified' | 'detected' | 'sync' | 'permission';
  unread: boolean;
};

export type DashboardData = {
  transactionCount: number;
  creditTransactionCount: number;
  verifiedCreditCount: number;
  unverifiedCreditCount: number;
  creditAlertsTotal: number;
  debitAlertsTotal: number;
  todayCreditAlertsTotal: number;
  statusCounts: Record<string, number>;
  weeklyCredits: { date: string; total: number }[];
  recentTransactions: Transaction[];
};

export type WalletData = {
  verifiedBalance: number | null;
  creditTransactionCount: number;
  creditAlertsTotal: number;
  debitAlertsTotal: number;
  transactionCount: number;
  recentTransactions: Transaction[];
  weeklyCredits: { date: string; total: number }[];
};

export type PageRequest = {
  limit: number;
  offset: number;
};

export type PageMetadata = {
  unreadCount?: number;
};

export type PaginatedResponse<T> = {
  items: T[];
  hasMore: boolean;
  meta?: PageMetadata;
};

export type MonitorSettings = {
  authorizedSenders: string[];
  authorizedNotificationApps: string[];
};

export type UserSettings = {
  paymentAlerts: boolean;
  syncAlerts: boolean;
  websiteOrderAutoApproval: boolean;
  websiteOrderManualApproval: boolean;
  upiMerchantVpa: string;
  upiMerchantName: string;
};

export type IntegrationSettings = {
  configured: boolean;
  websiteConnected: boolean;
  lastWebsiteConnection: string | null;
  merchantUserId: string;
  merchantOrderEndpoint: string;
  checkoutEndpoint: string;
};

export type GeneratedMerchantApiKey = {
  merchantApiKey: string;
  merchantUserId: string;
};

export type AppUpdateRelease = {
  version: string;
  name: string;
  notes: string;
  publishedAt: string | null;
  arm64ApkUrl: string | null;
  armv7ApkUrl: string | null;
};

export type PaymentOrderStatus = 'pending' | 'sms_candidate' | 'merchant_confirmed' | 'expired';

export type PaymentOrder = {
  id: string;
  referenceId: string;
  merchantOrderId?: string;
  baseAmount?: number;
  adjustment?: number;
  amount: number;
  status: PaymentOrderStatus;
  merchantConfirmed?: boolean;
  confirmationMethod?: 'merchant_manual' | 'sms_alert_auto' | null;
  confirmedAt?: string | null;
  expiresAt: string;
  createdAt: string;
  candidateTransactionId?: string;
  upiUri: string | null;
  qrCodeDataUrl: string | null;
};

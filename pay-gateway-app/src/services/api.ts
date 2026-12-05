import type {
  AppNotification,
  AppUpdateRelease,
  DashboardData,
  GeneratedMerchantApiKey,
  IntegrationSettings,
  MonitorSettings,
  PageRequest,
  PaginatedResponse,
  PaymentOrder,
  Transaction,
  UserSettings,
  WalletData,
} from '@/types/payment';
import type {
  NotificationPaymentAlert,
  SmsPaymentAlert,
} from '../../modules/pay-gateway-sms';

const API_BASE_URL = (
  process.env.EXPO_PUBLIC_API_URL || 'https://my-own-payment-gateway.onrender.com'
).replace(/\/+$/, '');
let authToken: string | null = null;
const apiUpdateListeners = new Set<() => void>();

export type AuthUser = {
  id: string;
  name: string;
  email: string;
  mobile: string;
  identifier: string;
};

export type AuthResult = {
  token: string;
  user: AuthUser;
};

export class ApiError extends Error {
  constructor(public readonly status: number, message: string) {
    super(message);
    this.name = 'ApiError';
  }
}

export function setAuthToken(token: string | null) {
  authToken = token;
}

export function getAuthToken() {
  return authToken;
}

export function getApiBaseUrl() {
  return API_BASE_URL;
}

export function subscribeToApiUpdates(listener: () => void) {
  apiUpdateListeners.add(listener);
  return () => {
    apiUpdateListeners.delete(listener);
  };
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      ...init?.headers,
      ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
    },
  });

  if (!response.ok) {
    const body: unknown = await response.json();
    const message = (
      typeof body === 'object' &&
      body !== null &&
      'error' in body &&
      typeof body.error === 'string'
    )
      ? body.error
      : `Request failed (${response.status}). Please try again.`;
    throw new ApiError(response.status, message);
  }

  const result = await response.json() as T;
  if ((init?.method ?? 'GET').toUpperCase() !== 'GET' && !path.startsWith('/api/auth/')) {
    apiUpdateListeners.forEach((listener) => listener());
  }
  return result;
}

export const api = {
  login: (identifier: string, password: string) =>
    request<AuthResult>('/api/auth/login', { method: 'POST', body: JSON.stringify({ identifier, password }) }),
  requestRegistrationOtp: (email: string) =>
    request<{ message: string }>('/api/auth/register/request-otp', {
      method: 'POST',
      body: JSON.stringify({ email }),
    }),
  requestProfileEmailOtp: (email: string) =>
    request<{ message: string }>('/api/auth/profile/email/request-otp', {
      method: 'POST',
      body: JSON.stringify({ email }),
    }),
  updateProfile: (data: { name: string; email: string; mobile: string; otp?: string }) =>
    request<{ user: AuthUser }>('/api/auth/profile', {
      method: 'PUT',
      body: JSON.stringify(data),
    }),
  register: (data: { name: string; email: string; password: string; otp: string }) =>
    request<AuthResult>('/api/auth/register', { method: 'POST', body: JSON.stringify(data) }),
  requestPasswordResetOtp: (email: string) =>
    request<{ message: string }>('/api/auth/password-reset/request-otp', {
      method: 'POST',
      body: JSON.stringify({ email }),
    }),
  resetPassword: (data: { email: string; otp: string; password: string }) =>
    request<{ message: string }>('/api/auth/password-reset', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  me: () => request<{ user: AuthUser }>('/api/auth/me'),
  health: () => request<{ status: string; database: string; timestamp: string }>('/api/health'),
  dashboard: () => request<DashboardData>('/api/dashboard'),
  paymentOrders: (page: PageRequest = { limit: 10, offset: 0 }) =>
    request<PaginatedResponse<PaymentOrder>>(
      `/api/payment-orders?limit=${page.limit}&offset=${page.offset}`,
    ),
  websiteOrders: (page: PageRequest = { limit: 10, offset: 0 }) =>
    request<PaginatedResponse<PaymentOrder>>(
      `/api/payment-orders?source=website&limit=${page.limit}&offset=${page.offset}`,
    ),
  confirmWebsiteOrder: (id: string) =>
    request<PaymentOrder>(`/api/payment-orders/${encodeURIComponent(id)}/confirm`, { method: 'POST' }),
  createPaymentOrder: (amount: number) =>
    request<PaymentOrder>('/api/payment-orders', {
      method: 'POST',
      body: JSON.stringify({ amount }),
    }),
  paymentOrder: (id: string) =>
    request<PaymentOrder>(`/api/payment-orders/${encodeURIComponent(id)}`),
  transactions: (page: PageRequest = { limit: 10, offset: 0 }) =>
    request<PaginatedResponse<Transaction>>(
      `/api/transactions?limit=${page.limit}&offset=${page.offset}`,
    ),
  transaction: (id: string) => request<Transaction>(`/api/transactions/${encodeURIComponent(id)}`),
  syncSmsMetadata: (alerts: SmsPaymentAlert[]) =>
    request<{ insertedCount: number; transactions: Transaction[] }>('/api/transactions/sms-sync', {
      method: 'POST',
      body: JSON.stringify({
        transactions: alerts.map(({ id, senderId, amount, direction, timestamp, reference }) => ({
          id,
          senderId,
          amount,
          direction,
          timestamp,
          ...(reference ? { reference } : {}),
        })),
      }),
    }),
  syncNotificationMetadata: (alerts: NotificationPaymentAlert[]) =>
    request<{ insertedCount: number; transactions: Transaction[] }>('/api/transactions/notification-sync', {
      method: 'POST',
      body: JSON.stringify({
        transactions: alerts.map(({ id, packageName, appName, amount, direction, timestamp, reference }) => ({
          id,
          packageName,
          appName,
          amount,
          direction,
          timestamp,
          ...(reference ? { reference } : {}),
        })),
      }),
    }),
  wallet: () => request<WalletData>('/api/wallet'),
  notifications: (page: PageRequest = { limit: 10, offset: 0 }) =>
    request<PaginatedResponse<AppNotification>>(
      `/api/notifications?limit=${page.limit}&offset=${page.offset}`,
    ),
  markNotificationRead: (id: string) =>
    request<{ success: boolean }>(`/api/notifications/${encodeURIComponent(id)}/read`, { method: 'PATCH' }),
  markAllNotificationsRead: () =>
    request<{ success: boolean }>('/api/notifications/read-all', { method: 'POST' }),
  monitorSettings: () => request<MonitorSettings>('/api/monitor/settings'),
  saveMonitorSettings: (settings: MonitorSettings) =>
    request<MonitorSettings>('/api/monitor/settings', { method: 'PUT', body: JSON.stringify(settings) }),
  settings: () => request<UserSettings>('/api/settings'),
  latestAppRelease: () => request<AppUpdateRelease | null>('/api/app-update'),
  integration: () => request<IntegrationSettings>('/api/integration'),
  generateMerchantApiKey: () =>
    request<GeneratedMerchantApiKey>('/api/integration/merchant-key', { method: 'POST' }),
  saveSettings: (settings: Partial<UserSettings>) =>
    request<UserSettings>('/api/settings', { method: 'PUT', body: JSON.stringify(settings) }),
};

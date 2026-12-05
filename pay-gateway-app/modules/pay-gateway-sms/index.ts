import { requireNativeModule } from 'expo';

export type SmsPaymentAlert = {
  id: string;
  senderId: string;
  amount: number;
  direction: 'credit' | 'debit';
  timestamp: number;
  reference?: string;
};

export type NotificationAppSource = {
  packageName: string;
  appName: string;
};

export type NotificationPaymentAlert = {
  id: string;
  packageName: string;
  appName: string;
  amount: number;
  direction: 'credit' | 'debit';
  timestamp: number;
  reference?: string;
};

type PayGatewaySmsNativeModule = {
  readPaymentAlerts: (senderIds: string[], maxResults: number) => Promise<SmsPaymentAlert[]>;
  hasNotificationAccess: () => Promise<boolean>;
  openNotificationAccessSettings: () => Promise<void>;
  openAppDetailsSettings: () => Promise<void>;
  getSupportedNotificationApps: () => Promise<NotificationAppSource[]>;
  configureNotificationSync: (
    accountId: string,
    apiBaseUrl: string,
    authToken: string,
    allowedPackages: string[],
  ) => Promise<void>;
  clearNotificationSync: () => Promise<void>;
  readNotificationPaymentAlerts: (
    accountId: string,
    maxResults: number,
  ) => Promise<NotificationPaymentAlert[]>;
  acknowledgeNotificationPaymentAlerts: (accountId: string, ids: string[]) => Promise<void>;
};

export function readPaymentAlerts(senderIds: string[], maxResults: number) {
  return requireNativeModule<PayGatewaySmsNativeModule>('PayGatewaySms')
    .readPaymentAlerts(senderIds, maxResults);
}

const notificationModule = () =>
  requireNativeModule<PayGatewaySmsNativeModule>('PayGatewaySms');

export function hasNotificationAccess() {
  return notificationModule().hasNotificationAccess();
}

export function openNotificationAccessSettings() {
  return notificationModule().openNotificationAccessSettings();
}

export function openAppDetailsSettings() {
  return notificationModule().openAppDetailsSettings();
}

export function getSupportedNotificationApps() {
  return notificationModule().getSupportedNotificationApps();
}

export function configureNotificationSync(
  accountId: string,
  apiBaseUrl: string,
  authToken: string,
  allowedPackages: string[],
) {
  return notificationModule().configureNotificationSync(
    accountId,
    apiBaseUrl,
    authToken,
    allowedPackages,
  );
}

export function clearNotificationSync() {
  return notificationModule().clearNotificationSync();
}

export function readNotificationPaymentAlerts(accountId: string, maxResults: number) {
  return notificationModule().readNotificationPaymentAlerts(accountId, maxResults);
}

export function acknowledgeNotificationPaymentAlerts(accountId: string, ids: string[]) {
  return notificationModule().acknowledgeNotificationPaymentAlerts(accountId, ids);
}

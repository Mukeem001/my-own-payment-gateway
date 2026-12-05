import { Platform } from 'react-native';
import {
  acknowledgeNotificationPaymentAlerts,
  clearNotificationSync,
  configureNotificationSync,
  getSupportedNotificationApps,
  hasNotificationAccess,
  openAppDetailsSettings,
  openNotificationAccessSettings,
  readNotificationPaymentAlerts,
  type NotificationAppSource,
  type NotificationPaymentAlert,
} from '../../modules/pay-gateway-sms';
import { getApiBaseUrl, getAuthToken } from '@/services/api';

function requireAndroid() {
  if (Platform.OS !== 'android') {
    throw new Error('Payment notification access is available only in the Android app.');
  }
}

export async function notificationAccessEnabled() {
  if (Platform.OS !== 'android') return false;
  return hasNotificationAccess();
}

export async function openNotificationSettings() {
  requireAndroid();
  return openNotificationAccessSettings();
}

export async function openPayGatewayAppSettings() {
  requireAndroid();
  return openAppDetailsSettings();
}

export async function loadSupportedNotificationApps(): Promise<NotificationAppSource[]> {
  requireAndroid();
  return getSupportedNotificationApps();
}

export async function configureAutomaticNotificationSync(
  accountId: string,
  allowedPackages: string[],
) {
  requireAndroid();
  const token = getAuthToken();
  if (!token) throw new Error('Sign in before enabling payment notification sync.');
  return configureNotificationSync(accountId, getApiBaseUrl(), token, allowedPackages);
}

export async function clearAutomaticNotificationSync() {
  if (Platform.OS !== 'android') return;
  return clearNotificationSync();
}

export async function readQueuedNotificationAlerts(
  accountId: string,
  maxResults = 300,
): Promise<NotificationPaymentAlert[]> {
  requireAndroid();
  return readNotificationPaymentAlerts(accountId, maxResults);
}

export async function acknowledgeQueuedNotificationAlerts(accountId: string, ids: string[]) {
  requireAndroid();
  return acknowledgeNotificationPaymentAlerts(accountId, ids);
}

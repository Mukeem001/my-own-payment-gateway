import AsyncStorage from '@react-native-async-storage/async-storage';
import { PermissionsAndroid, Platform } from 'react-native';
import {
  readPaymentAlerts,
  type SmsPaymentAlert,
} from '../../modules/pay-gateway-sms';

const SENDERS_KEY = 'pay-gateway.sms.allowed-senders.v1';

export async function loadAuthorizedSmsSenders(): Promise<string[]> {
  const saved = await AsyncStorage.getItem(SENDERS_KEY);
  if (!saved) return [];

  const value: unknown = JSON.parse(saved);
  if (!Array.isArray(value) || !value.every((item) => typeof item === 'string')) {
    throw new Error('Saved SMS sender settings are invalid. Remove and add the senders again.');
  }
  return value;
}

export async function saveAuthorizedSmsSenders(senderIds: string[]): Promise<void> {
  await AsyncStorage.setItem(SENDERS_KEY, JSON.stringify(senderIds));
}

export async function hasSmsReadPermission(): Promise<boolean> {
  if (Platform.OS !== 'android') return false;
  return PermissionsAndroid.check(PermissionsAndroid.PERMISSIONS.READ_SMS);
}

export async function requestSmsReadPermission(): Promise<boolean> {
  if (Platform.OS !== 'android') {
    throw new Error('SMS inbox access is available only in the Android app.');
  }

  const result = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.READ_SMS, {
    title: 'Allow payment SMS access',
    message: 'Pay Gateway reads only sender IDs you authorize. After you confirm a manual sync, it uploads parsed amount, direction, date, sender ID, and optional reference. Message text and OTPs are never stored or uploaded.',
    buttonPositive: 'Allow',
    buttonNegative: 'Deny',
  });
  return result === PermissionsAndroid.RESULTS.GRANTED;
}

export async function readAuthorizedPaymentSms(senderIds: string[]): Promise<SmsPaymentAlert[]> {
  if (Platform.OS !== 'android') {
    throw new Error('SMS inbox access is available only in the Android app.');
  }
  if (senderIds.length === 0) {
    throw new Error('Add at least one authorized sender ID before syncing.');
  }
  if (!(await hasSmsReadPermission())) {
    throw new Error('SMS permission is not granted. Choose “Allow SMS access” first.');
  }
  return readPaymentAlerts(senderIds, 300);
}

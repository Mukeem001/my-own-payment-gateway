import { randomUUID } from 'node:crypto';
import QRCode from 'qrcode';
import { Types } from 'mongoose';
import { env } from '../config/env';
import { AppSettings } from '../models/app-settings.model';
import { PaymentOrder } from '../models/payment-order.model';
import { getAlertMatchUpdate } from '../utils/payment-order-matching';

export const PAYMENT_ORDER_TTL_MS = 10 * 60 * 1000;

const merchantVpaPattern = /^[A-Za-z0-9._-]{2,256}@[A-Za-z0-9.-]{2,64}$/;

type SavedPaymentSettings = {
  upiMerchantVpa?: string;
  upiMerchantName?: string;
  websiteOrderAutoApproval?: boolean;
  websiteOrderManualApproval?: boolean;
} | null | undefined;

export function resolvePaymentOrderSettings(settings: SavedPaymentSettings) {
  return {
    upiMerchantVpa: settings?.upiMerchantVpa ?? env.upiMerchantVpa,
    upiMerchantName: settings?.upiMerchantName ?? env.upiMerchantName,
    websiteOrderAutoApproval:
      settings?.websiteOrderAutoApproval ?? env.websiteOrderAutoConfirmMatches,
    websiteOrderManualApproval: settings?.websiteOrderManualApproval ?? true,
  };
}

export async function getPaymentOrderSettings(userId: string) {
  const settings = await AppSettings.findOne({ userId }).lean();
  return resolvePaymentOrderSettings(settings);
}

export function isMerchantPaymentConfigured(settings: {
  upiMerchantVpa: string;
  upiMerchantName: string;
}) {
  return merchantVpaPattern.test(settings.upiMerchantVpa) && settings.upiMerchantName.trim().length > 0;
}

export function parseAmountPaise(value: unknown): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 1 || value > 1_000_000) {
    return null;
  }
  const amountPaise = Math.round(value * 100);
  if (!Number.isSafeInteger(amountPaise) || Math.abs(value * 100 - amountPaise) > 0.000001) {
    return null;
  }
  return amountPaise;
}

export async function expirePaymentOrders(userId?: string, now = new Date()) {
  await PaymentOrder.updateMany(
    {
      ...(userId ? { userId } : {}),
      active: true,
      status: { $in: ['pending', 'sms_candidate'] },
      expiresAt: { $lte: now },
    },
    { $set: { active: false, status: 'expired' } },
  );
}

export async function createUpiQr(
  amountPaise: number,
  referenceId: string,
  settings: { upiMerchantVpa: string; upiMerchantName: string },
) {
  const enc = encodeURIComponent;
  const upiUri =
    `upi://pay?pa=${settings.upiMerchantVpa}` +
    `&pn=${enc(settings.upiMerchantName)}` +
    `&am=${(amountPaise / 100).toFixed(2)}` +
    `&cu=INR` +
    `&tr=${enc(referenceId)}` +
    `&tn=${enc(`${referenceId}`)}`;

  const qrCodeDataUrl = await QRCode.toDataURL(upiUri, {
    errorCorrectionLevel: 'M',
    margin: 2,
    width: 640,
  });
  return { upiUri, qrCodeDataUrl };
}

export function newPaymentReference() {
  return `PG${randomUUID().replace(/-/g, '').slice(0, 20).toUpperCase()}`;
}

export async function matchCreditAlertToOrder(
  userId: string,
  amount: number,
  occurredAt: Date,
  transactionId: Types.ObjectId,
  autoConfirmWebsiteOrders: boolean,
) {
  const amountPaise = Math.round(amount * 100);
  const now = new Date();
  if (occurredAt > now) return null;
  return PaymentOrder.findOneAndUpdate(
    {
      userId,
      amountPaise,
      status: 'pending',
      active: true,
      createdAt: { $lte: occurredAt },
      expiresAt: { $gte: new Date(Math.max(occurredAt.getTime(), now.getTime())) },
      ...(autoConfirmWebsiteOrders ? { merchantOrderId: { $type: 'string' } } : {}),
    },
    getAlertMatchUpdate(
      autoConfirmWebsiteOrders,
      transactionId,
      now,
    ),
    { returnDocument: 'after' },
  ).lean();
}

export function serializePaymentOrder(
  order: {
    _id: Types.ObjectId;
    referenceId: string;
    amountPaise: number;
    baseAmountPaise?: number;
    adjustmentPaise?: number;
    merchantOrderId?: string;
    expiresAt: Date;
    createdAt: Date;
    candidateTransactionId?: Types.ObjectId;
    status: 'pending' | 'sms_candidate' | 'merchant_confirmed' | 'expired';
    confirmationMethod?: 'merchant_manual' | 'sms_alert_auto';
    confirmedAt?: Date | null;
  },
  qr?: { upiUri: string; qrCodeDataUrl: string },
) {
  return {
    id: order._id.toString(),
    referenceId: order.referenceId,
    amount: order.amountPaise / 100,
    ...(order.baseAmountPaise !== undefined
      ? { baseAmount: order.baseAmountPaise / 100 }
      : {}),
    ...(order.adjustmentPaise !== undefined
      ? { adjustment: order.adjustmentPaise / 100 }
      : {}),
    ...(order.merchantOrderId ? { merchantOrderId: order.merchantOrderId } : {}),
    status: order.status,
    merchantConfirmed: order.status === 'merchant_confirmed',
    confirmationMethod: order.status === 'merchant_confirmed'
      ? order.confirmationMethod ?? 'merchant_manual'
      : null,
    confirmedAt: order.confirmedAt?.toISOString() ?? null,
    expiresAt: order.expiresAt.toISOString(),
    createdAt: order.createdAt.toISOString(),
    ...(order.candidateTransactionId
      ? { candidateTransactionId: order.candidateTransactionId.toString() }
      : {}),
    ...(qr ?? { upiUri: null, qrCodeDataUrl: null }),
  };
}

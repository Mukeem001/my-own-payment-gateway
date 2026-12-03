import { createHash, createHmac } from 'node:crypto';
import { Router } from 'express';
import { Types } from 'mongoose';
import { env } from '../config/env';
import { requireMerchantApiKey } from '../middleware/merchant-api-key.middleware';
import { PaymentOrder } from '../models/payment-order.model';
import { User } from '../models/user.model';
import {
  createUpiQr,
  expirePaymentOrders,
  getPaymentOrderSettings,
  isMerchantPaymentConfigured,
  newPaymentReference,
  parseAmountPaise,
  PAYMENT_ORDER_TTL_MS,
} from '../services/payment-order.service';
import { findUniquePaymentAmount } from '../utils/unique-payment-amount';

const merchantOrdersRouter = Router();
const checkoutOrdersRouter = Router();
const merchantOrderIdPattern = /^[A-Za-z0-9._:-]{1,100}$/;
const checkoutTokenPattern = /^[A-Za-z0-9_-]{43}$/;
const MAX_CREATE_ATTEMPTS = 5;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isDuplicateKeyError(error: unknown) {
  return isRecord(error) && error.code === 11000;
}

function checkoutStatus(status: 'pending' | 'sms_candidate' | 'merchant_confirmed' | 'expired') {
  if (status === 'sms_candidate') return 'candidate';
  return status;
}

function checkoutTokenFor(userId: string, merchantOrderId: string) {
  return createHmac('sha256', env.authTokenSecret)
    .update(`checkout:${userId}:${merchantOrderId}`)
    .digest('base64url');
}

async function checkoutPayload(
  order: {
    _id: Types.ObjectId;
    userId: Types.ObjectId;
    referenceId: string;
    upiMerchantVpa?: string;
    upiMerchantName?: string;
    merchantOrderId?: string;
    baseAmountPaise?: number;
    adjustmentPaise?: number;
    amountPaise: number;
    status: 'pending' | 'sms_candidate' | 'merchant_confirmed' | 'expired';
    confirmationMethod?: 'merchant_manual' | 'sms_alert_auto';
    expiresAt: Date;
    confirmedAt?: Date | null;
  },
  checkoutToken: string,
) {
  let qr = null;
  if (order.status === 'pending') {
    const paymentSettings = order.upiMerchantVpa && order.upiMerchantName
      ? {
          upiMerchantVpa: order.upiMerchantVpa,
          upiMerchantName: order.upiMerchantName,
        }
      : await getPaymentOrderSettings(order.userId.toString());
    qr = await createUpiQr(order.amountPaise, order.referenceId, paymentSettings);
  }
  return {
    orderId: order._id.toString(),
    referenceId: order.referenceId,
    ...(order.merchantOrderId ? { merchantOrderId: order.merchantOrderId } : {}),
    currency: 'INR',
    baseAmount: (order.baseAmountPaise ?? order.amountPaise) / 100,
    adjustment: (order.adjustmentPaise ?? 0) / 100,
    amount: order.amountPaise / 100,
    status: checkoutStatus(order.status),
    paymentVerified: false,
    merchantConfirmed: order.status === 'merchant_confirmed',
    canFulfill: order.status === 'merchant_confirmed',
    confirmationMethod: order.status === 'merchant_confirmed'
      ? order.confirmationMethod ?? 'merchant_manual'
      : null,
    confirmedAt: order.confirmedAt?.toISOString() ?? null,
    upiUri: qr?.upiUri ?? null,
    qrCodeDataUrl: qr?.qrCodeDataUrl ?? null,
    checkoutToken,
    expiresAt: order.expiresAt.toISOString(),
    statusUrl: `/api/checkout/orders/${order._id.toString()}`,
  };
}

merchantOrdersRouter.post('/', requireMerchantApiKey, async (request, response, next) => {
  const body: unknown = request.body;
  if (!isRecord(body)) {
    response.status(400).json({ error: 'Provide an order amount.' });
    return;
  }

  const baseAmountPaise = parseAmountPaise(body.amount);
  if (baseAmountPaise === null) {
    response.status(400).json({
      error: 'Amount must be between ₹1 and ₹1,000,000 with at most 2 decimal places.',
    });
    return;
  }
  const merchantOrderId = body.merchantOrderId;
  if (
    typeof merchantOrderId !== 'string' ||
    !merchantOrderIdPattern.test(merchantOrderId)
  ) {
    response.status(400).json({
      error: 'merchantOrderId must be 1–100 characters using letters, numbers, dot, underscore, colon or hyphen.',
    });
    return;
  }
  const userId = response.locals.merchantUserId as string;
  try {
    const paymentSettings = await getPaymentOrderSettings(userId);
    if (!isMerchantPaymentConfigured(paymentSettings)) {
      response.status(503).json({ error: 'Direct UPI QR is not configured in the merchant account settings.' });
      return;
    }

    const userExists = await User.exists({ _id: userId });
    if (!userExists) {
      response.status(503).json({ error: 'The configured merchant account is not available.' });
      return;
    }

    const now = new Date();
    await expirePaymentOrders(undefined, now);
    const checkoutToken = checkoutTokenFor(userId, merchantOrderId);
    const checkoutTokenHash = createHash('sha256').update(checkoutToken).digest('hex');
    const existingOrder = await PaymentOrder.findOne({ userId, merchantOrderId }).lean();
    if (existingOrder) {
      if (existingOrder.baseAmountPaise !== baseAmountPaise) {
        response.status(409).json({
          error: 'merchantOrderId has already been used with a different amount.',
        });
        return;
      }
      if (existingOrder.checkoutTokenHash !== checkoutTokenHash) {
        await PaymentOrder.updateOne(
          { _id: existingOrder._id },
          { $set: { checkoutTokenHash } },
        );
      }
      const currentOrder = await PaymentOrder.findById(existingOrder._id).lean();
      if (!currentOrder) {
        response.status(404).json({ error: 'Checkout order not found.' });
        return;
      }
      response.status(200).json(await checkoutPayload(currentOrder, checkoutToken));
      return;
    }

    for (let attempt = 0; attempt < MAX_CREATE_ATTEMPTS; attempt += 1) {
      const activeOrders = await PaymentOrder.find({ active: true })
        .select({ amountPaise: 1 })
        .lean();
      const occupiedAmounts = new Set(activeOrders.map((order) => order.amountPaise));
      const uniqueAmount = findUniquePaymentAmount(baseAmountPaise, occupiedAmounts);
      if (!uniqueAmount) {
        response.status(409).json({
          error: 'No unique amount is available within the ₹0.01–₹0.99 adjustment range. Retry later or use a payment provider.',
        });
        return;
      }

      const referenceId = newPaymentReference();
      const expiresAt = new Date(now.getTime() + PAYMENT_ORDER_TTL_MS);
      try {
        const qr = await createUpiQr(uniqueAmount.amountPaise, referenceId, paymentSettings);
        const order = await PaymentOrder.create({
          userId,
          referenceId,
          amountPaise: uniqueAmount.amountPaise,
          upiMerchantVpa: paymentSettings.upiMerchantVpa,
          upiMerchantName: paymentSettings.upiMerchantName,
          baseAmountPaise,
          adjustmentPaise: uniqueAmount.adjustmentPaise,
          merchantOrderId,
          checkoutTokenHash,
          status: 'pending',
          active: true,
          expiresAt,
        });
        response.status(201).json({
          orderId: order._id.toString(),
          referenceId,
          merchantOrderId,
          currency: 'INR',
          baseAmount: baseAmountPaise / 100,
          adjustment: uniqueAmount.adjustmentPaise / 100,
          amount: uniqueAmount.amountPaise / 100,
          status: 'pending',
          paymentVerified: false,
          merchantConfirmed: false,
          canFulfill: false,
          confirmationMethod: null,
          confirmedAt: null,
          upiUri: qr.upiUri,
          qrCodeDataUrl: qr.qrCodeDataUrl,
          checkoutToken,
          expiresAt: expiresAt.toISOString(),
          statusUrl: `/api/checkout/orders/${order._id.toString()}`,
        });
        return;
      } catch (error) {
        if (!isDuplicateKeyError(error)) throw error;
        const duplicateOrder = await PaymentOrder.findOne({ userId, merchantOrderId }).lean();
        if (duplicateOrder) {
          if (duplicateOrder.baseAmountPaise !== baseAmountPaise) {
            response.status(409).json({
              error: 'merchantOrderId has already been used with a different amount.',
            });
            return;
          }
          response.status(200).json(await checkoutPayload(duplicateOrder, checkoutToken));
          return;
        }
      }
    }

    response.status(409).json({
      error: 'Could not reserve a unique payment amount due to concurrent orders. Retry the request.',
    });
  } catch (error) {
    next(error);
  }
});

checkoutOrdersRouter.get('/:orderId', async (request, response, next) => {
  const { orderId } = request.params;
  const checkoutToken = request.header('x-checkout-token');
  if (
    !Types.ObjectId.isValid(orderId) ||
    !checkoutToken ||
    !checkoutTokenPattern.test(checkoutToken)
  ) {
    response.status(404).json({ error: 'Checkout order not found.' });
    return;
  }

  try {
    const checkoutTokenHash = createHash('sha256').update(checkoutToken).digest('hex');
    let order = await PaymentOrder.findOne({ _id: orderId, checkoutTokenHash }).lean();
    if (!order) {
      response.status(404).json({ error: 'Checkout order not found.' });
      return;
    }

    await expirePaymentOrders(order.userId.toString());
    order = await PaymentOrder.findOne({ _id: orderId, checkoutTokenHash }).lean();
    if (!order) {
      response.status(404).json({ error: 'Checkout order not found.' });
      return;
    }

    response.json({
      orderId: order._id.toString(),
      referenceId: order.referenceId,
      ...(order.merchantOrderId ? { merchantOrderId: order.merchantOrderId } : {}),
      currency: 'INR',
      baseAmount: (order.baseAmountPaise ?? order.amountPaise) / 100,
      adjustment: (order.adjustmentPaise ?? 0) / 100,
      amount: order.amountPaise / 100,
      status: checkoutStatus(order.status),
      paymentVerified: false,
      merchantConfirmed: order.status === 'merchant_confirmed',
      canFulfill: order.status === 'merchant_confirmed',
      confirmationMethod: order.status === 'merchant_confirmed'
        ? order.confirmationMethod ?? 'merchant_manual'
        : null,
      confirmedAt: order.confirmedAt?.toISOString() ?? null,
      expiresAt: order.expiresAt.toISOString(),
    });
  } catch (error) {
    next(error);
  }
});

export { checkoutOrdersRouter, merchantOrdersRouter };

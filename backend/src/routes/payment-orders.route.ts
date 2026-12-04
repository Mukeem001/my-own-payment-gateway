import { Router } from 'express';
import { Types } from 'mongoose';
import { requireAuth } from '../middleware/auth.middleware';
import { PaymentOrder } from '../models/payment-order.model';
import {
  createUpiQr,
  expirePaymentOrders,
  getPaymentOrderSettings,
  isMerchantPaymentConfigured,
  newPaymentReference,
  parseAmountPaise,
  PAYMENT_ORDER_TTL_MS,
  serializePaymentOrder,
} from '../services/payment-order.service';
import { canMerchantConfirmWebsiteOrder } from '../utils/payment-order-confirmation';
import { parsePaginationParams } from '../utils/pagination';

const paymentOrdersRouter = Router();

function isDuplicateKeyError(error: unknown) {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === 11000;
}

paymentOrdersRouter.use(requireAuth);

paymentOrdersRouter.get('/', async (request, response, next) => {
  try {
    const userId = response.locals.userId as string;
    const websiteOrdersOnly = request.query.source === 'website';
    const pagination = parsePaginationParams(request.query.limit, request.query.offset);
    if ('error' in pagination) {
      response.status(400).json({ error: pagination.error });
      return;
    }

    await expirePaymentOrders(userId);
    const query = PaymentOrder.find({
      userId,
      ...(websiteOrdersOnly ? { merchantOrderId: { $exists: true } } : {}),
    })
      .sort({ createdAt: -1 });
    if (pagination.requested) {
      const orders = await query
        .skip(pagination.offset)
        .limit(pagination.limit + 1)
        .lean();
      response.json({
        items: orders.slice(0, pagination.limit).map((order) => serializePaymentOrder(order)),
        hasMore: orders.length > pagination.limit,
      });
      return;
    }

    const orders = await query.limit(websiteOrdersOnly ? 100 : 50).lean();
    response.json(orders.map((order) => serializePaymentOrder(order)));
  } catch (error) {
    next(error);
  }
});

paymentOrdersRouter.post('/', async (request, response, next) => {
  const userId = response.locals.userId as string;
  const body: unknown = request.body;
  const amountPaise =
    typeof body === 'object' && body !== null && !Array.isArray(body) && 'amount' in body
      ? parseAmountPaise(body.amount)
      : null;
  if (amountPaise === null) {
    response.status(400).json({ error: 'Amount must be between ₹1 and ₹1,000,000 with at most 2 decimal places.' });
    return;
  }
  const paymentSettings = await getPaymentOrderSettings(userId);
  if (!isMerchantPaymentConfigured(paymentSettings)) {
    response.status(503).json({
      error: 'UPI QR is not configured. Set a valid merchant VPA and name in Settings.',
    });
    return;
  }

  const referenceId = newPaymentReference();
  const now = new Date();
  const expiresAt = new Date(now.getTime() + PAYMENT_ORDER_TTL_MS);

  try {
    await expirePaymentOrders(undefined, now);
    const qr = await createUpiQr(amountPaise, referenceId, paymentSettings);
    const order = await PaymentOrder.create({
      userId,
      referenceId,
      amountPaise,
      upiMerchantVpa: paymentSettings.upiMerchantVpa,
      upiMerchantName: paymentSettings.upiMerchantName,
      status: 'pending',
      active: true,
      expiresAt,
    });
    response.status(201).json(serializePaymentOrder(order, qr));
  } catch (error) {
    if (isDuplicateKeyError(error)) {
      response.status(409).json({
        error: 'An active order already uses this exact amount. Use a different unique amount or wait until it expires.',
      });
      return;
    }
    next(error);
  }
});

paymentOrdersRouter.get('/:id', async (request, response, next) => {
  if (!Types.ObjectId.isValid(request.params.id)) {
    response.status(404).json({ error: 'Payment order not found.' });
    return;
  }
  try {
    const userId = response.locals.userId as string;
    await expirePaymentOrders(userId);
    const order = await PaymentOrder.findOne({
      _id: request.params.id,
      userId,
    }).lean();
    if (!order) {
      response.status(404).json({ error: 'Payment order not found.' });
      return;
    }
    let qr;
    if (order.status === 'pending') {
      const paymentSettings = await getPaymentOrderSettings(userId);
      qr = await createUpiQr(order.amountPaise, order.referenceId, {
        upiMerchantVpa: order.upiMerchantVpa ?? paymentSettings.upiMerchantVpa,
        upiMerchantName: order.upiMerchantName ?? paymentSettings.upiMerchantName,
      });
    }
    response.json(serializePaymentOrder(order, qr));
  } catch (error) {
    next(error);
  }
});

paymentOrdersRouter.post('/:id/confirm', async (request, response, next) => {
  if (!Types.ObjectId.isValid(request.params.id)) {
    response.status(404).json({ error: 'Payment order not found.' });
    return;
  }

  try {
    const userId = response.locals.userId as string;
    const paymentSettings = await getPaymentOrderSettings(userId);
    const now = new Date();
    await expirePaymentOrders(userId, now);
    const filter = {
      _id: request.params.id,
      userId,
      merchantOrderId: { $type: 'string' },
    };
    const existingOrder = await PaymentOrder.findOne(filter).lean();
    if (!existingOrder) {
      response.status(404).json({ error: 'Website payment order not found.' });
      return;
    }
    if (existingOrder.status === 'merchant_confirmed') {
      response.json(serializePaymentOrder(existingOrder));
      return;
    }
    if (!canMerchantConfirmWebsiteOrder(
      existingOrder,
      now,
      paymentSettings.websiteOrderManualApproval,
    )) {
      response.status(409).json({
        error: 'Manual approval is disabled or this order is not an unexpired, alert-matched website order.',
      });
      return;
    }

    const confirmedOrder = await PaymentOrder.findOneAndUpdate(
      { ...filter, status: 'sms_candidate', active: true, expiresAt: { $gt: now } },
      {
        $set: {
          status: 'merchant_confirmed',
          active: false,
          confirmedAt: now,
          confirmedByUserId: userId,
          confirmationMethod: 'merchant_manual',
        },
      },
      { returnDocument: 'after' },
    ).lean();
    if (confirmedOrder) {
      response.json(serializePaymentOrder(confirmedOrder));
      return;
    }

    const latestOrder = await PaymentOrder.findOne(filter).lean();
    if (latestOrder?.status === 'merchant_confirmed') {
      response.json(serializePaymentOrder(latestOrder));
      return;
    }
    response.status(409).json({
      error: 'The website payment order changed before confirmation. Refresh and verify its current status.',
    });
  } catch (error) {
    next(error);
  }
});

export default paymentOrdersRouter;

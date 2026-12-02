import { Router } from 'express';
import { Types } from 'mongoose';
import { requireAuth } from '../middleware/auth.middleware';
import { PaymentOrder } from '../models/payment-order.model';
import {
  createUpiQr,
  expirePaymentOrders,
  isMerchantPaymentConfigured,
  newPaymentReference,
  parseAmountPaise,
  PAYMENT_ORDER_TTL_MS,
  serializePaymentOrder,
} from '../services/payment-order.service';
import { canMerchantConfirmWebsiteOrder } from '../utils/payment-order-confirmation';

const paymentOrdersRouter = Router();

function isDuplicateKeyError(error: unknown) {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === 11000;
}

paymentOrdersRouter.use(requireAuth);

paymentOrdersRouter.get('/', async (_request, response, next) => {
  try {
    const userId = response.locals.userId as string;
    const websiteOrdersOnly = _request.query.source === 'website';
    await expirePaymentOrders(userId);
    const orders = await PaymentOrder.find({
      userId,
      ...(websiteOrdersOnly ? { merchantOrderId: { $exists: true } } : {}),
    })
      .sort({ createdAt: -1 })
      .limit(websiteOrdersOnly ? 100 : 50)
      .lean();
    response.json(orders.map((order) => serializePaymentOrder(order)));
  } catch (error) {
    next(error);
  }
});

paymentOrdersRouter.post('/', async (request, response, next) => {
  const body: unknown = request.body;
  const amountPaise =
    typeof body === 'object' && body !== null && !Array.isArray(body) && 'amount' in body
      ? parseAmountPaise(body.amount)
      : null;
  if (amountPaise === null) {
    response.status(400).json({ error: 'Amount must be between ₹1 and ₹1,000,000 with at most 2 decimal places.' });
    return;
  }
  if (!isMerchantPaymentConfigured()) {
    response.status(503).json({
      error: 'UPI QR is not configured. Set a valid UPI_MERCHANT_VPA and UPI_MERCHANT_NAME in the backend .env.',
    });
    return;
  }

  const userId = response.locals.userId as string;
  const referenceId = newPaymentReference();
  const now = new Date();
  const expiresAt = new Date(now.getTime() + PAYMENT_ORDER_TTL_MS);

  try {
    await expirePaymentOrders(undefined, now);
    const qr = await createUpiQr(amountPaise, referenceId);
    const order = await PaymentOrder.create({
      userId,
      referenceId,
      amountPaise,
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
    const qr = order.status === 'pending'
      ? await createUpiQr(order.amountPaise, order.referenceId)
      : undefined;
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
    if (!canMerchantConfirmWebsiteOrder(existingOrder, now)) {
      response.status(409).json({
        error: 'Only an unexpired, alert-matched website order can be manually confirmed.',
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

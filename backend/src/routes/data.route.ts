import { Router } from 'express';
import { Types } from 'mongoose';
import { env } from '../config/env';
import { requireAuth } from '../middleware/auth.middleware';
import { AppSettings } from '../models/app-settings.model';
import { MonitorSettings } from '../models/monitor-settings.model';
import { NotificationRecord } from '../models/notification.model';
import { TransactionRecord } from '../models/transaction.model';
import {
  matchCreditAlertToOrder,
  resolvePaymentOrderSettings,
} from '../services/payment-order.service';
import {
  filterSupportedNotificationApps,
  SUPPORTED_NOTIFICATION_APP_PACKAGES,
} from '../utils/supported-notification-apps';
import { generateMerchantApiKey, hashMerchantApiKey } from '../utils/merchant-api-key';
import { parsePaginationParams } from '../utils/pagination';

const dataRouter = Router();
const MAX_SYNC_BATCH = 300;
const senderPattern = /^[A-Za-z0-9._-]{2,32}$/;
const sourceIdPattern = /^[A-Za-z0-9_-]{1,128}$/;
const referencePattern = /^[A-Za-z0-9/_-]{1,64}$/;
const packageNamePattern = /^[A-Za-z0-9_]+(?:\.[A-Za-z0-9_]+)+$/;
const merchantVpaPattern = /^[A-Za-z0-9._-]{2,256}@[A-Za-z0-9.-]{2,64}$/;
const directionValues = new Set(['credit', 'debit']);
const visibleTransactionOriginFilter = {
  $or: [
    { origin: { $ne: 'notification' } },
    {
      origin: 'notification',
      sourcePackage: { $in: [...SUPPORTED_NOTIFICATION_APP_PACKAGES] },
    },
  ],
};
const istDateFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Kolkata',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

type SyncItem = {
  sourceId: string;
  senderId: string;
  origin: 'sms' | 'notification';
  sourcePackage?: string;
  amount: number;
  direction: 'credit' | 'debit';
  occurredAt: Date;
  reference?: string;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isDuplicateKeyError(error: unknown) {
  return isRecord(error) && error.code === 11000;
}

function parseSyncItems(value: unknown, origin: SyncItem['origin']): SyncItem[] | null {
  if (!Array.isArray(value) || value.length > MAX_SYNC_BATCH) return null;
  const parsed: SyncItem[] = [];

  for (const entry of value) {
    if (!isRecord(entry)) return null;
    const rawSourceId = entry.id;
    const sourceLabel = origin === 'sms' ? entry.senderId : entry.appName;
    const sourcePackage =
      origin === 'notification' && typeof entry.packageName === 'string'
        ? entry.packageName
        : undefined;
    const amount = entry.amount;
    const direction = entry.direction;
    const timestamp = entry.timestamp;
    const reference = entry.reference;

    if (
      typeof rawSourceId !== 'string' ||
      !sourceIdPattern.test(rawSourceId) ||
      typeof sourceLabel !== 'string' ||
      (origin === 'sms'
        ? !senderPattern.test(sourceLabel)
        : (sourceLabel.trim().length < 2 ||
          sourceLabel.trim().length > 80 ||
          sourcePackage === undefined ||
          sourcePackage.length > 255 ||
          !packageNamePattern.test(sourcePackage))) ||
      typeof amount !== 'number' ||
      !Number.isFinite(amount) ||
      amount <= 0 ||
      amount > 1_000_000_000 ||
      typeof direction !== 'string' ||
      !directionValues.has(direction) ||
      typeof timestamp !== 'number' ||
      !Number.isSafeInteger(timestamp) ||
      !Number.isFinite(new Date(timestamp).getTime()) ||
      (reference !== undefined &&
        (typeof reference !== 'string' || (reference !== '' && !referencePattern.test(reference))))
    ) {
      return null;
    }

    const item: SyncItem = {
      sourceId: origin === 'sms' ? rawSourceId : `notification-${rawSourceId}`,
      senderId: sourceLabel.trim(),
      origin,
      amount,
      direction: direction as SyncItem['direction'],
      occurredAt: new Date(timestamp),
      ...(typeof reference === 'string' && reference ? { reference } : {}),
    };
    if (sourcePackage !== undefined) item.sourcePackage = sourcePackage;
    parsed.push(item);
  }

  return parsed;
}

function serializeTransaction(record: {
  _id: Types.ObjectId;
  sourceId: string;
  senderId: string;
  origin?: 'sms' | 'notification';
  sourcePackage?: string;
  amount: number;
  direction: 'credit' | 'debit';
  status: 'unverified';
  reference?: string;
  occurredAt: Date;
}) {
  const today = Date.parse(`${istDateFormatter.format(new Date())}T00:00:00Z`);
  const eventDay = Date.parse(`${istDateFormatter.format(record.occurredAt)}T00:00:00Z`);
  const origin = record.origin ?? 'sms';
  const sourceName = origin === 'notification' ? `Notification · ${record.senderId}` : `SMS · ${record.senderId}`;
  return {
    id: record._id.toString(),
    sourceId: record.sourceId,
    origin,
    ...(record.sourcePackage ? { sourcePackage: record.sourcePackage } : {}),
    reference: record.reference ?? 'Not provided by sender',
    amount: record.amount,
    direction: record.direction,
    status: record.status,
    source: sourceName,
    name: origin === 'notification' ? 'Payment notification' : 'Payment SMS',
    date: record.occurredAt.toLocaleString('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: 'numeric',
      month: 'short',
      hour: 'numeric',
      minute: '2-digit',
    }),
    occurredAt: record.occurredAt.toISOString(),
    ageDays: Math.max(0, Math.floor((today - eventDay) / 86_400_000)),
    note: origin === 'notification'
      ? 'Parsed metadata from an authorized app notification. This alert is not payment verification.'
      : 'Parsed metadata from a manual device sync. This alert is not payment verification.',
  };
}

async function getSummary(userId: string) {
  const todayKey = istDateFormatter.format(new Date());
  const [year, month, day] = todayKey.split('-').map(Number);
  const todayUtc = Date.UTC(year, month - 1, day);
  const weekStart = new Date(todayUtc - (5 * 60 + 30) * 60_000 - 6 * 86_400_000);

  const [result = { totals: [], statuses: [], weekly: [] }] = await TransactionRecord.aggregate([
    {
      $match: {
        userId: new Types.ObjectId(userId),
        ...visibleTransactionOriginFilter,
      },
    },
    {
      $facet: {
        totals: [
          {
            $group: {
              _id: null,
              transactionCount: { $sum: 1 },
              creditTransactionCount: {
                $sum: { $cond: [{ $eq: ['$direction', 'credit'] }, 1, 0] },
              },
              verifiedCreditCount: {
                $sum: {
                  $cond: [
                    {
                      $and: [
                        { $eq: ['$direction', 'credit'] },
                        { $eq: ['$status', 'verified'] },
                      ],
                    },
                    1,
                    0,
                  ],
                },
              },
              unverifiedCreditCount: {
                $sum: {
                  $cond: [
                    {
                      $and: [
                        { $eq: ['$direction', 'credit'] },
                        { $eq: ['$status', 'unverified'] },
                      ],
                    },
                    1,
                    0,
                  ],
                },
              },
              creditAlertsTotal: {
                $sum: { $cond: [{ $eq: ['$direction', 'credit'] }, '$amount', 0] },
              },
              debitAlertsTotal: {
                $sum: { $cond: [{ $eq: ['$direction', 'debit'] }, '$amount', 0] },
              },
              todayCreditAlertsTotal: {
                $sum: {
                  $cond: [
                    {
                      $and: [
                        { $eq: ['$direction', 'credit'] },
                        {
                          $eq: [
                            {
                              $dateToString: {
                                format: '%Y-%m-%d',
                                date: '$occurredAt',
                                timezone: 'Asia/Kolkata',
                              },
                            },
                            todayKey,
                          ],
                        },
                      ],
                    },
                    '$amount',
                    0,
                  ],
                },
              },
            },
          },
        ],
        statuses: [{ $group: { _id: '$status', count: { $sum: 1 } } }],
        weekly: [
          { $match: { occurredAt: { $gte: weekStart } } },
          {
            $group: {
              _id: {
                $dateToString: {
                  format: '%Y-%m-%d',
                  date: '$occurredAt',
                  timezone: 'Asia/Kolkata',
                },
              },
              creditTotal: {
                $sum: { $cond: [{ $eq: ['$direction', 'credit'] }, '$amount', 0] },
              },
            },
          },
          { $sort: { _id: 1 } },
        ],
      },
    },
  ]);
  const totals = result.totals[0] ?? {
    transactionCount: 0,
    creditTransactionCount: 0,
    verifiedCreditCount: 0,
    unverifiedCreditCount: 0,
    creditAlertsTotal: 0,
    debitAlertsTotal: 0,
    todayCreditAlertsTotal: 0,
  };
  const statusCounts = Object.fromEntries(
    result.statuses.map((entry: { _id: string; count: number }) => [entry._id, entry.count]),
  );
  const totalsByDay = new Map(
    result.weekly.map((entry: { _id: string; creditTotal: number }) => [entry._id, entry.creditTotal]),
  );
  const weeklyCredits = Array.from({ length: 7 }, (_, index) => {
    const date = new Date(todayUtc - (6 - index) * 86_400_000).toISOString().slice(0, 10);
    return { date, total: totalsByDay.get(date) ?? 0 };
  });
  const recent = await TransactionRecord.find({ userId, ...visibleTransactionOriginFilter })
    .sort({ occurredAt: -1 })
    .limit(5)
    .lean();

  return {
    transactionCount: totals.transactionCount,
    creditTransactionCount: totals.creditTransactionCount,
    verifiedCreditCount: totals.verifiedCreditCount,
    unverifiedCreditCount: totals.unverifiedCreditCount,
    creditAlertsTotal: totals.creditAlertsTotal,
    debitAlertsTotal: totals.debitAlertsTotal,
    todayCreditAlertsTotal: totals.todayCreditAlertsTotal,
    statusCounts,
    weeklyCredits,
    recentTransactions: recent.map(serializeTransaction),
  };
}

dataRouter.use(requireAuth);

dataRouter.get('/dashboard', async (_request, response, next) => {
  try {
    response.json(await getSummary(response.locals.userId));
  } catch (error) {
    next(error);
  }
});

dataRouter.get('/wallet', async (_request, response, next) => {
  try {
    const summary = await getSummary(response.locals.userId);
    response.json({
      verifiedBalance: null,
      creditTransactionCount: summary.creditTransactionCount,
      creditAlertsTotal: summary.creditAlertsTotal,
      debitAlertsTotal: summary.debitAlertsTotal,
      transactionCount: summary.transactionCount,
      recentTransactions: summary.recentTransactions,
      weeklyCredits: summary.weeklyCredits,
    });
  } catch (error) {
    next(error);
  }
});

dataRouter.get('/transactions', async (request, response, next) => {
  try {
    const pagination = parsePaginationParams(request.query.limit, request.query.offset);
    if ('error' in pagination) {
      response.status(400).json({ error: pagination.error });
      return;
    }

    const query = TransactionRecord.find({
      userId: response.locals.userId,
      ...visibleTransactionOriginFilter,
    })
      .sort({ occurredAt: -1 });
    if (pagination.requested) {
      const records = await query
        .skip(pagination.offset)
        .limit(pagination.limit + 1)
        .lean();
      response.json({
        items: records.slice(0, pagination.limit).map(serializeTransaction),
        hasMore: records.length > pagination.limit,
      });
      return;
    }

    const records = await query.limit(500).lean();
    response.json(records.map(serializeTransaction));
  } catch (error) {
    next(error);
  }
});

dataRouter.get('/transactions/:id', async (request, response, next) => {
  try {
    const id = request.params.id;
    const record = await TransactionRecord.findOne(
      {
        ...(Types.ObjectId.isValid(id)
          ? { _id: id }
          : { sourceId: id.startsWith('sms-') ? id.slice(4) : id }),
        userId: response.locals.userId,
        ...visibleTransactionOriginFilter,
      },
    ).lean();
    if (!record) {
      response.status(404).json({ error: 'Transaction not found.' });
      return;
    }
    response.json(serializeTransaction(record));
  } catch (error) {
    next(error);
  }
});

async function persistParsedTransactions(userId: string, items: SyncItem[]) {
  const insertedSourceIds: string[] = [];
  for (const item of items) {
    try {
      const result = await TransactionRecord.updateOne(
        { userId, sourceId: item.sourceId },
        {
          $setOnInsert: {
            ...item,
            userId,
            status: 'unverified',
          },
        },
        { upsert: true },
      );
      if (result.upsertedCount > 0) insertedSourceIds.push(item.sourceId);
    } catch (error) {
      if (!isDuplicateKeyError(error)) throw error;
    }
  }

  const records = await TransactionRecord.find({
    userId,
    sourceId: { $in: items.map((item) => item.sourceId) },
  })
    .sort({ occurredAt: -1 })
    .lean();

  if (insertedSourceIds.length > 0) {
    const settings = await AppSettings.findOne({ userId }).lean();
    const newRecords = records.filter((record) => insertedSourceIds.includes(record.sourceId));
    const ownerId = new Types.ObjectId(userId);
    const notifications: {
      userId: Types.ObjectId;
      transactionId?: Types.ObjectId;
      title: string;
      description: string;
      kind: 'detected' | 'sync';
      isRead: boolean;
    }[] = settings?.paymentAlerts === false
      ? []
      : newRecords.map((record) => ({
          userId: ownerId,
          transactionId: record._id,
          title: `${record.direction === 'credit' ? 'Credit' : 'Debit'} alert detected`,
          description: `₹${record.amount.toLocaleString('en-IN')} · ${record.origin === 'notification' ? 'Notification' : 'SMS'} · ${record.senderId}. Not independently verified.`,
          kind: 'detected',
          isRead: false,
        }));
    for (const record of newRecords) {
      if (record.direction !== 'credit') continue;
      const order = await matchCreditAlertToOrder(
        userId,
        record.amount,
        record.occurredAt,
        record._id,
        settings?.websiteOrderAutoApproval ?? env.websiteOrderAutoConfirmMatches,
      );
      if (order && settings?.paymentAlerts !== false) {
        notifications.push({
          userId: ownerId,
          transactionId: record._id,
          title: order.status === 'merchant_confirmed'
            ? 'Website order auto-confirmed'
            : 'Possible order payment match',
          description: order.status === 'merchant_confirmed'
            ? `₹${record.amount.toLocaleString('en-IN')} matched order ${order.referenceId} and was auto-confirmed from an incoming alert. Verify independently; this is not bank/provider verification.`
            : `₹${record.amount.toLocaleString('en-IN')} matches order ${order.referenceId}. Verify independently; the order is not marked paid.`,
          kind: 'detected',
          isRead: false,
        });
      }
    }
    if (settings?.syncAlerts !== false) {
      notifications.push({
        userId: ownerId,
        title: 'Payment alerts synced',
        description: `${insertedSourceIds.length} new unverified alert${insertedSourceIds.length === 1 ? '' : 's'} saved to your account.`,
        kind: 'sync',
        isRead: false,
      });
    }
    if (notifications.length > 0) await NotificationRecord.insertMany(notifications);
  }

  return {
    insertedCount: insertedSourceIds.length,
    transactions: records.map(serializeTransaction),
  };
}

dataRouter.post('/transactions/sms-sync', async (request, response, next) => {
  const body: unknown = request.body;
  const items = isRecord(body) ? parseSyncItems(body.transactions, 'sms') : null;
  if (!items) {
    response.status(400).json({ error: `Provide up to ${MAX_SYNC_BATCH} valid parsed SMS records.` });
    return;
  }
  if (items.length === 0) {
    response.json({ insertedCount: 0, transactions: [] });
    return;
  }

  try {
    const userId = response.locals.userId as string;
    const monitorSettings = await MonitorSettings.findOne({ userId }).lean();
    const allowedSenders = new Set<string>(
      (monitorSettings?.authorizedSenders ?? []).map((sender: string) => sender.toLowerCase()),
    );
    if (items.some((item) => !allowedSenders.has(item.senderId.toLowerCase()))) {
      response.status(403).json({ error: 'Sync includes a sender ID that is not authorized in your settings.' });
      return;
    }
    response.status(201).json(await persistParsedTransactions(userId, items));
  } catch (error) {
    next(error);
  }
});

dataRouter.post('/transactions/notification-sync', async (request, response, next) => {
  const body: unknown = request.body;
  const items = isRecord(body) ? parseSyncItems(body.transactions, 'notification') : null;
  if (!items) {
    response.status(400).json({ error: `Provide up to ${MAX_SYNC_BATCH} valid parsed notification records.` });
    return;
  }
  if (items.length === 0) {
    response.json({ insertedCount: 0, transactions: [] });
    return;
  }

  try {
    const userId = response.locals.userId as string;
    const monitorSettings = await MonitorSettings.findOne({ userId }).lean();
    const allowedApps = new Set(
      filterSupportedNotificationApps(monitorSettings?.authorizedNotificationApps),
    );
    if (items.some((item) =>
      !item.sourcePackage ||
      !SUPPORTED_NOTIFICATION_APP_PACKAGES.has(item.sourcePackage) ||
      !allowedApps.has(item.sourcePackage),
    )) {
      response.status(403).json({ error: 'Sync includes an app that is not authorized in your settings.' });
      return;
    }
    response.status(201).json(await persistParsedTransactions(userId, items));
  } catch (error) {
    next(error);
  }
});

dataRouter.get('/notifications', async (request, response, next) => {
  try {
    const userId = response.locals.userId as string;
    const pagination = parsePaginationParams(request.query.limit, request.query.offset);
    if ('error' in pagination) {
      response.status(400).json({ error: pagination.error });
      return;
    }

    const query = NotificationRecord.find({ userId })
      .sort({ createdAt: -1 });
    const records = pagination.requested
      ? await query.skip(pagination.offset).limit(pagination.limit + 1).lean()
      : await query.limit(100).lean();
    const items = (pagination.requested ? records.slice(0, pagination.limit) : records).map((record) => ({
      id: record._id.toString(),
      title: record.title,
      description: record.description,
      time: record.createdAt.toLocaleString('en-IN', {
        timeZone: 'Asia/Kolkata',
        day: 'numeric',
        month: 'short',
        hour: 'numeric',
        minute: '2-digit',
      }),
      kind: record.kind,
      unread: !record.isRead,
    }));

    if (pagination.requested) {
      response.json({
        items,
        hasMore: records.length > pagination.limit,
        meta: { unreadCount: await NotificationRecord.countDocuments({ userId, isRead: false }) },
      });
      return;
    }
    response.json(items);
  } catch (error) {
    next(error);
  }
});

dataRouter.patch('/notifications/:id/read', async (request, response, next) => {
  if (!Types.ObjectId.isValid(request.params.id)) {
    response.status(404).json({ error: 'Notification not found.' });
    return;
  }

  try {
    const result = await NotificationRecord.updateOne(
      { _id: request.params.id, userId: response.locals.userId },
      { $set: { isRead: true } },
    );
    if (result.matchedCount === 0) {
      response.status(404).json({ error: 'Notification not found.' });
      return;
    }
    response.json({ success: true });
  } catch (error) {
    next(error);
  }
});

dataRouter.post('/notifications/read-all', async (_request, response, next) => {
  try {
    await NotificationRecord.updateMany(
      { userId: response.locals.userId, isRead: false },
      { $set: { isRead: true } },
    );
    response.json({ success: true });
  } catch (error) {
    next(error);
  }
});

dataRouter.get('/monitor/settings', async (_request, response, next) => {
  try {
    const settings = await MonitorSettings.findOne({ userId: response.locals.userId }).lean();
    response.json({
      authorizedSenders: settings?.authorizedSenders ?? [],
      authorizedNotificationApps: filterSupportedNotificationApps(settings?.authorizedNotificationApps),
    });
  } catch (error) {
    next(error);
  }
});

dataRouter.put('/monitor/settings', async (request, response, next) => {
  const body: unknown = request.body;
  if (!isRecord(body)) {
    response.status(400).json({ error: 'Provide authorizedSenders and/or authorizedNotificationApps.' });
    return;
  }
  const updates: {
    authorizedSenders?: string[];
    authorizedNotificationApps?: string[];
  } = {};
  if ('authorizedSenders' in body) {
    const senders = body.authorizedSenders;
    if (
      !Array.isArray(senders) ||
      senders.length > 20 ||
      !senders.every((sender) => typeof sender === 'string' && senderPattern.test(sender.trim()))
    ) {
      response.status(400).json({ error: 'Provide up to 20 valid authorized sender IDs.' });
      return;
    }
    updates.authorizedSenders = [...new Set(senders.map((sender) => sender.trim()))];
    if (updates.authorizedSenders.length !== senders.length) {
      response.status(400).json({ error: 'Sender IDs must be unique.' });
      return;
    }
  }
  if ('authorizedNotificationApps' in body) {
    const apps = body.authorizedNotificationApps;
    if (
      !Array.isArray(apps) ||
      apps.length > 20 ||
      !apps.every((app) =>
        typeof app === 'string' &&
        app.length <= 255 &&
        packageNamePattern.test(app.trim()) &&
        SUPPORTED_NOTIFICATION_APP_PACKAGES.has(app.trim()),
      )
    ) {
      response.status(400).json({ error: 'Choose only supported payment apps from the app list.' });
      return;
    }
    updates.authorizedNotificationApps = [...new Set(apps.map((app) => app.trim()))];
    if (updates.authorizedNotificationApps.length !== apps.length) {
      response.status(400).json({ error: 'Notification app packages must be unique.' });
      return;
    }
  }
  if (Object.keys(updates).length === 0) {
    response.status(400).json({ error: 'Provide authorizedSenders and/or authorizedNotificationApps.' });
    return;
  }

  try {
    const settings = await MonitorSettings.findOneAndUpdate(
      { userId: response.locals.userId },
      { $set: updates },
      { upsert: true, returnDocument: 'after', runValidators: true, setDefaultsOnInsert: true },
    ).lean();
    response.json({
      authorizedSenders: settings.authorizedSenders,
      authorizedNotificationApps: filterSupportedNotificationApps(settings.authorizedNotificationApps),
    });
  } catch (error) {
    next(error);
  }
});

dataRouter.get('/settings', async (_request, response, next) => {
  try {
    const settings = await AppSettings.findOne({ userId: response.locals.userId }).lean();
    const paymentSettings = resolvePaymentOrderSettings(settings);
    response.json({
      paymentAlerts: settings?.paymentAlerts ?? true,
      syncAlerts: settings?.syncAlerts ?? true,
      ...paymentSettings,
    });
  } catch (error) {
    next(error);
  }
});

dataRouter.get('/integration', async (_request, response, next) => {
  try {
    const userId = response.locals.userId as string;
    const settings = await AppSettings.findOne({ userId })
      .select('+merchantApiKeyHash')
      .lean();
    const configured = Boolean(settings?.merchantApiKeyHash) ||
      Boolean(env.merchantApiKey && env.merchantUserId === userId);

    response.json({
      configured,
      merchantUserId: userId,
      websiteConnected: configured && Boolean(settings?.merchantLastConnectedAt),
      lastWebsiteConnection: configured
        ? settings?.merchantLastConnectedAt?.toISOString() ?? null
        : null,
      merchantOrderEndpoint: '/api/merchant/orders',
      checkoutEndpoint: '/api/checkout/orders',
    });
  } catch (error) {
    next(error);
  }
});

dataRouter.post('/integration/merchant-key', async (_request, response, next) => {
  try {
    const userId = response.locals.userId as string;
    const merchantApiKey = generateMerchantApiKey();
    const merchantApiKeyHash = hashMerchantApiKey(merchantApiKey);

    await AppSettings.findOneAndUpdate(
      { userId },
      { $set: { merchantApiKeyHash, merchantLastConnectedAt: null } },
      { upsert: true, runValidators: true, setDefaultsOnInsert: true },
    );

    response.status(201).json({ merchantApiKey, merchantUserId: userId });
  } catch (error) {
    next(error);
  }
});

dataRouter.put('/settings', async (request, response, next) => {
  const body: unknown = request.body;
  if (!isRecord(body)) {
    response.status(400).json({ error: 'Provide one or more valid settings.' });
    return;
  }

  const updates: {
    paymentAlerts?: boolean;
    syncAlerts?: boolean;
    websiteOrderAutoApproval?: boolean;
    websiteOrderManualApproval?: boolean;
    upiMerchantVpa?: string;
    upiMerchantName?: string;
  } = {};
  const booleanSettings = [
    'paymentAlerts',
    'syncAlerts',
    'websiteOrderAutoApproval',
    'websiteOrderManualApproval',
  ] as const;
  for (const key of booleanSettings) {
    if (key in body) {
      if (typeof body[key] !== 'boolean') {
        response.status(400).json({ error: `${key} must be a boolean value.` });
        return;
      }
      updates[key] = body[key];
    }
  }
  if ('upiMerchantVpa' in body) {
    if (
      typeof body.upiMerchantVpa !== 'string' ||
      !merchantVpaPattern.test(body.upiMerchantVpa.trim())
    ) {
      response.status(400).json({ error: 'Provide a valid UPI merchant VPA.' });
      return;
    }
    updates.upiMerchantVpa = body.upiMerchantVpa.trim();
  }
  if ('upiMerchantName' in body) {
    if (
      typeof body.upiMerchantName !== 'string' ||
      body.upiMerchantName.trim().length < 1 ||
      body.upiMerchantName.trim().length > 80
    ) {
      response.status(400).json({ error: 'UPI merchant name must be between 1 and 80 characters.' });
      return;
    }
    updates.upiMerchantName = body.upiMerchantName.trim();
  }
  if (Object.keys(updates).length === 0) {
    response.status(400).json({ error: 'Provide one or more valid settings.' });
    return;
  }

  try {
    const settings = await AppSettings.findOneAndUpdate(
      { userId: response.locals.userId },
      { $set: updates },
      { upsert: true, returnDocument: 'after', runValidators: true, setDefaultsOnInsert: true },
    ).lean();
    const paymentSettings = resolvePaymentOrderSettings(settings);
    response.json({
      paymentAlerts: settings.paymentAlerts,
      syncAlerts: settings.syncAlerts,
      ...paymentSettings,
    });
  } catch (error) {
    next(error);
  }
});

export default dataRouter;

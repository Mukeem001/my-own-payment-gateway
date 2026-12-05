import mongoose from 'mongoose';
import { env } from './env';
import { User } from '../models/user.model';
import { AppSettings } from '../models/app-settings.model';
import { MonitorSettings } from '../models/monitor-settings.model';
import { NotificationRecord } from '../models/notification.model';
import { PaymentOrder } from '../models/payment-order.model';
import { TransactionRecord } from '../models/transaction.model';
import { ApkRelease } from '../models/apk-release.model';
import { EmailOtp } from '../models/email-otp.model';

export async function connectToDatabase() {
  await mongoose.connect(env.mongoUri, { serverSelectionTimeoutMS: 5000 });

  let indexes: Awaited<ReturnType<typeof User.collection.indexes>> = [];
  try {
    indexes = await User.collection.indexes();
  } catch (error) {
    if (
      typeof error !== 'object' ||
      error === null ||
      !('code' in error) ||
      error.code !== 26
    ) {
      throw error;
    }
  }

  const legacyEmailIndex = indexes.find(
    (index) => index.name === 'email_1' && index.unique && !index.sparse,
  );
  if (legacyEmailIndex?.name) {
    await User.collection.dropIndex(legacyEmailIndex.name);
  }

  await Promise.all([
    User.createIndexes(),
    TransactionRecord.createIndexes(),
    NotificationRecord.createIndexes(),
    PaymentOrder.createIndexes(),
    ApkRelease.createIndexes(),
    MonitorSettings.createIndexes(),
    AppSettings.createIndexes(),
    EmailOtp.createIndexes(),
  ]);
  console.info('Connected to MongoDB.');
}

import { timingSafeEqual } from 'node:crypto';
import type { RequestHandler } from 'express';
import { env } from '../config/env';
import { AppSettings } from '../models/app-settings.model';
import { hashMerchantApiKey } from '../utils/merchant-api-key';

export const requireMerchantApiKey: RequestHandler = async (request, response, next) => {
  const providedKey = request.header('x-api-key');
  if (!providedKey) {
    response.status(401).json({ error: 'A valid merchant API key is required.' });
    return;
  }

  try {
    const keyHash = hashMerchantApiKey(providedKey);
    const settings = await AppSettings.findOne({ merchantApiKeyHash: keyHash })
      .select('userId')
      .lean();
    if (settings) {
      await AppSettings.updateOne(
        { merchantApiKeyHash: keyHash },
        { $set: { merchantLastConnectedAt: new Date() } },
      );
      response.locals.merchantUserId = settings.userId.toString();
      next();
      return;
    }

    if (!env.merchantApiKey || !env.merchantUserId) {
      response.status(401).json({ error: 'A valid merchant API key is required.' });
      return;
    }

    const provided = Buffer.from(providedKey, 'utf8');
    const expected = Buffer.from(env.merchantApiKey, 'utf8');
    if (provided.length !== expected.length || !timingSafeEqual(provided, expected)) {
      response.status(401).json({ error: 'A valid merchant API key is required.' });
      return;
    }

    await AppSettings.findOneAndUpdate(
      { userId: env.merchantUserId },
      { $set: { merchantLastConnectedAt: new Date() } },
      { upsert: true, runValidators: true, setDefaultsOnInsert: true },
    );
    response.locals.merchantUserId = env.merchantUserId;
    next();
  } catch (error) {
    next(error);
  }
};

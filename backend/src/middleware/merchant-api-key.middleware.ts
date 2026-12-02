import { timingSafeEqual } from 'node:crypto';
import type { RequestHandler } from 'express';
import { env } from '../config/env';

export const requireMerchantApiKey: RequestHandler = (request, response, next) => {
  if (!env.merchantApiKey || !env.merchantUserId) {
    response.status(503).json({ error: 'Merchant website API is not configured.' });
    return;
  }

  const providedKey = request.header('x-api-key');
  if (!providedKey) {
    response.status(401).json({ error: 'A valid merchant API key is required.' });
    return;
  }

  const provided = Buffer.from(providedKey, 'utf8');
  const expected = Buffer.from(env.merchantApiKey, 'utf8');
  if (provided.length !== expected.length || !timingSafeEqual(provided, expected)) {
    response.status(401).json({ error: 'A valid merchant API key is required.' });
    return;
  }

  response.locals.merchantUserId = env.merchantUserId;
  next();
};

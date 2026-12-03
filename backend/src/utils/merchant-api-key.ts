import { createHash, randomBytes } from 'node:crypto';

export function generateMerchantApiKey() {
  return randomBytes(32).toString('hex');
}

export function hashMerchantApiKey(apiKey: string) {
  return createHash('sha256').update(apiKey).digest('hex');
}

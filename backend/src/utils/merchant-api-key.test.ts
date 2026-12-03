import assert from 'node:assert/strict';
import test from 'node:test';
import { generateMerchantApiKey, hashMerchantApiKey } from './merchant-api-key';

test('generates a cryptographically random 256-bit API key', () => {
  const firstKey = generateMerchantApiKey();
  const secondKey = generateMerchantApiKey();

  assert.match(firstKey, /^[a-f\d]{64}$/);
  assert.notEqual(firstKey, secondKey);
});

test('hashes an API key consistently without returning the plaintext', () => {
  const apiKey = 'a'.repeat(64);
  const hash = hashMerchantApiKey(apiKey);

  assert.match(hash, /^[a-f\d]{64}$/);
  assert.equal(hash, hashMerchantApiKey(apiKey));
  assert.notEqual(hash, apiKey);
  assert.notEqual(hash, hashMerchantApiKey(`${apiKey}b`));
});

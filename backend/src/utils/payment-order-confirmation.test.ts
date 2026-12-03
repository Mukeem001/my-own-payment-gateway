import assert from 'node:assert/strict';
import test from 'node:test';
import { canMerchantConfirmWebsiteOrder } from './payment-order-confirmation';

const now = new Date('2026-12-03T00:00:00.000Z');

test('allows manual confirmation only for an active, unexpired alert match', () => {
  assert.equal(
    canMerchantConfirmWebsiteOrder({
      status: 'sms_candidate',
      active: true,
      expiresAt: new Date(now.getTime() + 1_000),
    }, now),
    true,
  );
});

test('rejects unmatched, expired, inactive, and already confirmed orders', () => {
  const cases = [
    { status: 'pending', active: true, expiresAt: new Date(now.getTime() + 1_000) },
    { status: 'sms_candidate', active: false, expiresAt: new Date(now.getTime() + 1_000) },
    { status: 'sms_candidate', active: true, expiresAt: now },
    { status: 'merchant_confirmed', active: false, expiresAt: new Date(now.getTime() + 1_000) },
  ];

  for (const order of cases) {
    assert.equal(canMerchantConfirmWebsiteOrder(order, now), false);
  }
});

test('rejects manual confirmation when the merchant has disabled it', () => {
  assert.equal(
    canMerchantConfirmWebsiteOrder({
      status: 'sms_candidate',
      active: true,
      expiresAt: new Date(now.getTime() + 1_000),
    }, now, false),
    false,
  );
});

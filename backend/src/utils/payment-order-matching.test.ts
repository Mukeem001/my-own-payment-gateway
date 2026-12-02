import assert from 'node:assert/strict';
import test from 'node:test';
import { Types } from 'mongoose';
import { getAlertMatchUpdate } from './payment-order-matching';

test('auto mode confirms an alert-matched website order and records its method', () => {
  const transactionId = new Types.ObjectId();
  const confirmedAt = new Date('2026-12-03T00:00:00.000Z');

  assert.deepEqual(getAlertMatchUpdate(true, transactionId, confirmedAt), {
    $set: {
      status: 'merchant_confirmed',
      active: false,
      candidateTransactionId: transactionId,
      confirmationMethod: 'sms_alert_auto',
      confirmedAt,
    },
  });
});

test('manual mode leaves an alert match as a candidate', () => {
  const transactionId = new Types.ObjectId();

  assert.deepEqual(getAlertMatchUpdate(false, transactionId, new Date()), {
    $set: {
      status: 'sms_candidate',
      candidateTransactionId: transactionId,
    },
  });
});

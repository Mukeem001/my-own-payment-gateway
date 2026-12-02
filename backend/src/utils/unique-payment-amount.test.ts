import assert from 'node:assert/strict';
import test from 'node:test';
import {
  findUniquePaymentAmount,
  MAX_PAYMENT_AMOUNT_PAISE,
  MAX_UNIQUE_AMOUNT_ADJUSTMENT_PAISE,
} from './unique-payment-amount';

test('chooses a free payable amount with a disclosed paise adjustment', () => {
  const baseAmountPaise = 14_500;
  const occupiedAmounts = new Set([14_501, 14_502, 14_503]);

  const result = findUniquePaymentAmount(baseAmountPaise, occupiedAmounts);

  assert.ok(result);
  assert.equal(result.amountPaise, baseAmountPaise + result.adjustmentPaise);
  assert.ok(result.adjustmentPaise >= 1);
  assert.ok(result.adjustmentPaise <= MAX_UNIQUE_AMOUNT_ADJUSTMENT_PAISE);
  assert.equal(occupiedAmounts.has(result.amountPaise), false);
});

test('returns no amount when all adjustment slots are occupied', () => {
  const baseAmountPaise = 14_500;
  const occupiedAmounts = new Set(
    Array.from(
      { length: MAX_UNIQUE_AMOUNT_ADJUSTMENT_PAISE },
      (_, index) => baseAmountPaise + index + 1,
    ),
  );

  assert.equal(findUniquePaymentAmount(baseAmountPaise, occupiedAmounts), null);
});

test('does not exceed the maximum supported UPI amount', () => {
  const result = findUniquePaymentAmount(MAX_PAYMENT_AMOUNT_PAISE - 1, new Set());

  assert.ok(result);
  assert.ok(result.amountPaise <= MAX_PAYMENT_AMOUNT_PAISE);
});

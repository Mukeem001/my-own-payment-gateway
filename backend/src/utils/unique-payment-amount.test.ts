import assert from 'node:assert/strict';
import test from 'node:test';
import {
  findUniquePaymentAmount,
  MAX_PAYMENT_AMOUNT_PAISE,
  MAX_UNIQUE_AMOUNT_ADJUSTMENT_PAISE,
} from './unique-payment-amount';

test('chooses a free payable amount with a disclosed paise adjustment', () => {
  const baseAmountPaise = 14_500;
  const occupiedAmounts = new Set([14_499, 14_498, 14_497]);

  const result = findUniquePaymentAmount(baseAmountPaise, occupiedAmounts);

  assert.ok(result);
  assert.equal(result.amountPaise, baseAmountPaise - result.adjustmentPaise);
  assert.ok(result.adjustmentPaise >= 1);
  assert.ok(result.adjustmentPaise <= MAX_UNIQUE_AMOUNT_ADJUSTMENT_PAISE);
  assert.equal(occupiedAmounts.has(result.amountPaise), false);
});

test('subtracts the unique adjustment from the entered amount', () => {
  const baseAmountPaise = 1_000;
  const freeAdjustmentPaise = 77;
  const occupiedAmounts = new Set(
    Array.from(
      { length: MAX_UNIQUE_AMOUNT_ADJUSTMENT_PAISE },
      (_, index) => baseAmountPaise - index - 1,
    ).filter((amountPaise) => amountPaise !== baseAmountPaise - freeAdjustmentPaise),
  );

  const result = findUniquePaymentAmount(baseAmountPaise, occupiedAmounts);

  assert.deepEqual(result, { amountPaise: 923, adjustmentPaise: 77 });
});

test('returns no amount when all adjustment slots are occupied', () => {
  const baseAmountPaise = 14_500;
  const occupiedAmounts = new Set(
    Array.from(
      { length: MAX_UNIQUE_AMOUNT_ADJUSTMENT_PAISE },
      (_, index) => baseAmountPaise - index - 1,
    ),
  );

  assert.equal(findUniquePaymentAmount(baseAmountPaise, occupiedAmounts), null);
});

test('does not reduce the payable amount below ₹1', () => {
  assert.equal(findUniquePaymentAmount(100, new Set()), null);

  const result = findUniquePaymentAmount(101, new Set());

  assert.deepEqual(result, { amountPaise: 100, adjustmentPaise: 1 });
});

test('does not exceed the maximum supported UPI amount', () => {
  const result = findUniquePaymentAmount(MAX_PAYMENT_AMOUNT_PAISE - 1, new Set());

  assert.ok(result);
  assert.ok(result.amountPaise <= MAX_PAYMENT_AMOUNT_PAISE);
});

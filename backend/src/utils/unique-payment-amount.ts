import { randomInt } from 'node:crypto';

export const MAX_UNIQUE_AMOUNT_ADJUSTMENT_PAISE = 99;
export const MAX_PAYMENT_AMOUNT_PAISE = 100_000_000;

export function findUniquePaymentAmount(
  baseAmountPaise: number,
  occupiedAmounts: ReadonlySet<number>,
) {
  const start = randomInt(1, MAX_UNIQUE_AMOUNT_ADJUSTMENT_PAISE + 1);
  for (let offset = 0; offset < MAX_UNIQUE_AMOUNT_ADJUSTMENT_PAISE; offset += 1) {
    const adjustmentPaise =
      ((start - 1 + offset) % MAX_UNIQUE_AMOUNT_ADJUSTMENT_PAISE) + 1;
    const amountPaise = baseAmountPaise - adjustmentPaise;
    if (
      amountPaise >= 100 &&
      amountPaise <= MAX_PAYMENT_AMOUNT_PAISE &&
      !occupiedAmounts.has(amountPaise)
    ) {
      return { amountPaise, adjustmentPaise };
    }
  }
  return null;
}

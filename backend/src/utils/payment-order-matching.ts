import { Types } from 'mongoose';

export function getAlertMatchUpdate(
  autoConfirm: boolean,
  transactionId: Types.ObjectId,
  confirmedAt: Date,
) {
  return autoConfirm
    ? {
        $set: {
          status: 'merchant_confirmed' as const,
          active: false,
          candidateTransactionId: transactionId,
          confirmationMethod: 'sms_alert_auto' as const,
          confirmedAt,
        },
      }
    : {
        $set: {
          status: 'sms_candidate' as const,
          candidateTransactionId: transactionId,
        },
      };
}

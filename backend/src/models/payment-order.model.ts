import { model, models, Schema } from 'mongoose';

const paymentOrderSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    referenceId: { type: String, required: true, maxlength: 32, unique: true },
    amountPaise: { type: Number, required: true, min: 100, max: 100_000_000 },
    upiMerchantVpa: { type: String, maxlength: 323 },
    upiMerchantName: { type: String, maxlength: 80 },
    baseAmountPaise: { type: Number, min: 100, max: 100_000_000 },
    adjustmentPaise: { type: Number, min: 0, max: 99 },
    merchantOrderId: { type: String, trim: true, maxlength: 100 },
    checkoutTokenHash: { type: String, maxlength: 64 },
    status: {
      type: String,
      enum: ['pending', 'sms_candidate', 'merchant_confirmed', 'expired'],
      default: 'pending',
      required: true,
    },
    active: { type: Boolean, default: true, required: true },
    expiresAt: { type: Date, required: true },
    candidateTransactionId: { type: Schema.Types.ObjectId, ref: 'TransactionRecord' },
    confirmationMethod: { type: String, enum: ['merchant_manual', 'sms_alert_auto'] },
    confirmedAt: { type: Date },
    confirmedByUserId: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true, autoIndex: false, strict: 'throw' },
);

paymentOrderSchema.index(
  { amountPaise: 1 },
  { unique: true, partialFilterExpression: { active: true } },
);
paymentOrderSchema.index({ userId: 1, createdAt: -1 });
paymentOrderSchema.index({ checkoutTokenHash: 1 }, { unique: true, sparse: true });
paymentOrderSchema.index(
  { userId: 1, merchantOrderId: 1 },
  { unique: true, partialFilterExpression: { merchantOrderId: { $type: 'string' } } },
);

export const PaymentOrder =
  models.PaymentOrder ?? model('PaymentOrder', paymentOrderSchema);

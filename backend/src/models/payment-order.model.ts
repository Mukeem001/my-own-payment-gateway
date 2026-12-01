import { model, models, Schema } from 'mongoose';

const paymentOrderSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    referenceId: { type: String, required: true, maxlength: 32, unique: true },
    amountPaise: { type: Number, required: true, min: 100, max: 100_000_000 },
    status: {
      type: String,
      enum: ['pending', 'sms_candidate', 'expired'],
      default: 'pending',
      required: true,
    },
    active: { type: Boolean, default: true, required: true },
    expiresAt: { type: Date, required: true },
    candidateTransactionId: { type: Schema.Types.ObjectId, ref: 'TransactionRecord' },
  },
  { timestamps: true, autoIndex: false, strict: 'throw' },
);

paymentOrderSchema.index(
  { amountPaise: 1 },
  { unique: true, partialFilterExpression: { active: true } },
);
paymentOrderSchema.index({ userId: 1, createdAt: -1 });

export const PaymentOrder =
  models.PaymentOrder ?? model('PaymentOrder', paymentOrderSchema);

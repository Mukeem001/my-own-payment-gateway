import { model, models, Schema } from 'mongoose';

const transactionSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    sourceId: { type: String, required: true, maxlength: 128 },
    senderId: { type: String, required: true, maxlength: 80 },
    origin: { type: String, enum: ['sms', 'notification'], default: 'sms', required: true },
    sourcePackage: { type: String, maxlength: 255 },
    amount: { type: Number, required: true, min: 0.01, max: 1_000_000_000 },
    direction: { type: String, enum: ['credit', 'debit'], required: true },
    status: { type: String, enum: ['unverified'], default: 'unverified', required: true },
    reference: { type: String, maxlength: 64 },
    occurredAt: { type: Date, required: true },
  },
  { timestamps: true, autoIndex: false, strict: 'throw' },
);

transactionSchema.index({ userId: 1, sourceId: 1 }, { unique: true });
transactionSchema.index({ userId: 1, occurredAt: -1 });

export const TransactionRecord = models.TransactionRecord ?? model('TransactionRecord', transactionSchema);

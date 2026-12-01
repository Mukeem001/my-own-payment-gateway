import { model, models, Schema } from 'mongoose';

const notificationSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    transactionId: { type: Schema.Types.ObjectId, ref: 'TransactionRecord' },
    title: { type: String, required: true, maxlength: 80 },
    description: { type: String, required: true, maxlength: 240 },
    kind: { type: String, enum: ['detected', 'sync'], required: true },
    isRead: { type: Boolean, default: false, required: true },
  },
  { timestamps: true, autoIndex: false, strict: 'throw' },
);

notificationSchema.index({ userId: 1, createdAt: -1 });

export const NotificationRecord =
  models.NotificationRecord ?? model('NotificationRecord', notificationSchema);

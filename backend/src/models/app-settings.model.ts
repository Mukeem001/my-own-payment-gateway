import { model, models, Schema } from 'mongoose';

const appSettingsSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    paymentAlerts: { type: Boolean, default: true, required: true },
    syncAlerts: { type: Boolean, default: true, required: true },
  },
  { timestamps: true, autoIndex: false, strict: 'throw' },
);

export const AppSettings = models.AppSettings ?? model('AppSettings', appSettingsSchema);

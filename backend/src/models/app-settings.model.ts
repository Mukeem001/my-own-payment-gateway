import { model, models, Schema } from 'mongoose';

const appSettingsSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    paymentAlerts: { type: Boolean, default: true, required: true },
    syncAlerts: { type: Boolean, default: true, required: true },
    websiteOrderAutoApproval: { type: Boolean },
    websiteOrderManualApproval: { type: Boolean },
    upiMerchantVpa: { type: String, trim: true, maxlength: 323 },
    upiMerchantName: { type: String, trim: true, maxlength: 80 },
    merchantApiKeyHash: { type: String, select: false, match: /^[a-f\d]{64}$/ },
    merchantLastConnectedAt: { type: Date },
  },
  { timestamps: true, autoIndex: false, strict: 'throw' },
);

export const AppSettings = models.AppSettings ?? model('AppSettings', appSettingsSchema);

import { model, models, Schema } from 'mongoose';

const monitorSettingsSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    authorizedSenders: {
      type: [{ type: String, trim: true, maxlength: 32 }],
      default: [],
      validate: (senders: string[]) => senders.length <= 20,
    },
    authorizedNotificationApps: {
      type: [{ type: String, trim: true, maxlength: 255 }],
      default: [],
      validate: (packages: string[]) => packages.length <= 20,
    },
  },
  { timestamps: true, autoIndex: false, strict: 'throw' },
);

export const MonitorSettings =
  models.MonitorSettings ?? model('MonitorSettings', monitorSettingsSchema);

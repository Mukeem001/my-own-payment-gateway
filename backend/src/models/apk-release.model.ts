import { model, models, Schema } from 'mongoose';

const apkReleaseSchema = new Schema(
  {
    versionCode: { type: Number, required: true, min: 1, unique: true },
    versionName: {
      type: String,
      required: true,
      match: /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/,
    },
    notes: { type: String, trim: true, maxlength: 4000, default: '' },
    updateUrl: { type: String, trim: true, maxlength: 2048, default: '' },
    arm64UpdateUrl: { type: String, trim: true, maxlength: 2048, default: '' },
    armv7UpdateUrl: { type: String, trim: true, maxlength: 2048, default: '' },
    fileId: { type: Schema.Types.ObjectId },
    fileName: { type: String, trim: true, maxlength: 255, default: '' },
    fileSize: { type: Number, min: 0, default: 0 },
    isActive: { type: Boolean, required: true, default: false },
  },
  { timestamps: true, autoIndex: false, strict: 'throw' },
);

apkReleaseSchema.index({ isActive: 1, versionCode: -1 });

export const ApkRelease = models.ApkRelease ?? model('ApkRelease', apkReleaseSchema);

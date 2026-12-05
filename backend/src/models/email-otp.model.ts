import { model, models, Schema, type InferSchemaType } from 'mongoose';

const emailOtpSchema = new Schema(
  {
    email: { type: String, required: true, lowercase: true, trim: true, maxlength: 254 },
    purpose: { type: String, required: true, enum: ['register', 'password-reset', 'profile-email-change'] },
    codeHash: { type: String, required: true },
    sentAt: { type: Date, required: true },
    expiresAt: { type: Date, required: true },
    attempts: { type: Number, required: true, default: 0 },
  },
  { timestamps: true, autoIndex: false },
);

emailOtpSchema.index({ email: 1, purpose: 1 }, { unique: true });
emailOtpSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export type EmailOtpDocument = InferSchemaType<typeof emailOtpSchema>;
export const EmailOtp = models.EmailOtp ?? model('EmailOtp', emailOtpSchema);

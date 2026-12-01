import { model, models, Schema, type InferSchemaType } from 'mongoose';

const userSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    email: { type: String, trim: true, lowercase: true, unique: true, sparse: true, maxlength: 254 },
    mobile: { type: String, trim: true, unique: true, sparse: true, maxlength: 20 },
    passwordHash: { type: String, required: true, select: false },
  },
  { timestamps: true, autoIndex: false },
);

export type UserDocument = InferSchemaType<typeof userSchema>;
export const User = models.User ?? model('User', userSchema);

import { createTransport } from 'nodemailer';
import { env } from '../config/env';
import { EmailOtp } from '../models/email-otp.model';
import { generateEmailOtp, hashEmailOtp, type EmailOtpPurpose } from '../utils/email-otp';

export const emailOtpExpiresInMs = 10 * 60 * 1000;
const resendCooldownMs = 60 * 1000;
const maximumAttempts = 5;

const transporter = env.emailSmtp
  ? createTransport({
      host: env.emailSmtp.host,
      port: env.emailSmtp.port,
      secure: env.emailSmtp.secure,
      auth: {
        user: env.emailSmtp.user,
        pass: env.emailSmtp.password,
      },
      tls: { minVersion: 'TLSv1.2' },
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
      socketTimeout: 15_000,
    })
  : null;

export class EmailDeliveryNotConfiguredError extends Error {
  constructor() {
    super('Email verification is not configured. Please contact support.');
    this.name = 'EmailDeliveryNotConfiguredError';
  }
}

export class EmailOtpCooldownError extends Error {
  constructor() {
    super('Please wait a minute before requesting another code.');
    this.name = 'EmailOtpCooldownError';
  }
}

export async function sendEmailOtp(email: string, purpose: EmailOtpPurpose) {
  if (!transporter || !env.emailSmtp) throw new EmailDeliveryNotConfiguredError();

  const now = new Date();
  const cutoff = new Date(now.getTime() - resendCooldownMs);
  const current = await EmailOtp.findOne({ email, purpose });
  if (current && current.sentAt.getTime() > cutoff.getTime()) {
    throw new EmailOtpCooldownError();
  }

  const code = generateEmailOtp();
  const codeHash = hashEmailOtp(email, purpose, code, env.authTokenSecret);
  const expiresAt = new Date(now.getTime() + emailOtpExpiresInMs);
  let record;

  if (current) {
    record = await EmailOtp.findOneAndUpdate(
      { _id: current._id, sentAt: { $lte: cutoff } },
      { $set: { codeHash, sentAt: now, expiresAt, attempts: 0 } },
      { new: true },
    );
    if (!record) throw new EmailOtpCooldownError();
  } else {
    try {
      record = await EmailOtp.create({
        email,
        purpose,
        codeHash,
        sentAt: now,
        expiresAt,
        attempts: 0,
      });
    } catch (error) {
      if (
        typeof error === 'object' &&
        error !== null &&
        'code' in error &&
        error.code === 11000
      ) {
        throw new EmailOtpCooldownError();
      }
      throw error;
    }
  }

  const subject = purpose === 'register'
    ? 'Verify your Pay Gateway email'
    : 'Reset your Pay Gateway password';
  const action = purpose === 'register' ? 'verify your email address' : 'reset your password';

  try {
    await transporter.sendMail({
      from: env.emailSmtp.from,
      to: email,
      subject,
      text: `Your Pay Gateway verification code is ${code}. Enter this code to ${action}. It expires in 10 minutes. If you did not request this, you can ignore this email.`,
      html: `<div style="font-family:Arial,sans-serif;max-width:480px;margin:auto;color:#14212b"><h2>Pay Gateway</h2><p>Use this code to ${action}:</p><p style="font-size:30px;font-weight:bold;letter-spacing:8px">${code}</p><p>This code expires in 10 minutes. If you did not request this, you can ignore this email.</p></div>`,
    });
  } catch (error) {
    await EmailOtp.deleteOne({ _id: record._id, codeHash });
    throw error;
  }
}

export async function consumeEmailOtp(
  email: string,
  purpose: EmailOtpPurpose,
  code: string,
) {
  const now = new Date();
  const codeHash = hashEmailOtp(email, purpose, code, env.authTokenSecret);
  const consumed = await EmailOtp.findOneAndDelete({
    email,
    purpose,
    codeHash,
    expiresAt: { $gt: now },
    attempts: { $lt: maximumAttempts },
  });
  if (consumed) return true;

  await EmailOtp.updateOne(
    { email, purpose, expiresAt: { $gt: now }, attempts: { $lt: maximumAttempts } },
    { $inc: { attempts: 1 } },
  );
  return false;
}

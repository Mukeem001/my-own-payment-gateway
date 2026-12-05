import { createHmac, randomInt } from 'node:crypto';

export type EmailOtpPurpose = 'register' | 'password-reset' | 'profile-email-change';

export function generateEmailOtp() {
  return randomInt(100_000, 1_000_000).toString();
}

export function hashEmailOtp(
  email: string,
  purpose: EmailOtpPurpose,
  code: string,
  secret: string,
) {
  return createHmac('sha256', secret)
    .update(`${purpose}:${email}:${code}`, 'utf8')
    .digest('hex');
}

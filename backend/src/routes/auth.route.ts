import { Router, type NextFunction, type Response } from 'express';
import rateLimit from 'express-rate-limit';
import { requireAuth } from '../middleware/auth.middleware';
import { User } from '../models/user.model';
import { EmailDeliveryNotConfiguredError, EmailOtpCooldownError, consumeEmailOtp, sendEmailOtp } from '../services/email-otp.service';
import { createAuthToken } from '../utils/auth-token';
import { hashPassword, verifyPassword } from '../utils/password';

const authRouter = Router();
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const mobilePattern = /^\+?[0-9\s-]{8,15}$/;
const otpRequestLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  handler: (_request, response) => {
    response.status(429).json({ error: 'Too many code requests. Please try again later.' });
  },
});

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function publicUser(user: { _id: { toString(): string }; name: string; email?: string; mobile?: string }) {
  return {
    id: user._id.toString(),
    name: user.name,
    email: user.email ?? '',
    mobile: user.mobile ?? '',
    identifier: user.email ?? user.mobile ?? '',
  };
}

function normalizeIdentifier(value: string) {
  const trimmed = value.trim();
  if (emailPattern.test(trimmed)) {
    return { type: 'email' as const, value: trimmed.toLowerCase() };
  }

  if (mobilePattern.test(trimmed)) {
    return { type: 'mobile' as const, value: trimmed.replace(/[\s-]/g, '') };
  }

  return null;
}

function normalizeEmail(value: unknown) {
  if (typeof value !== 'string') return null;
  const email = value.trim().toLowerCase();
  return email.length <= 254 && emailPattern.test(email) ? email : null;
}

function handleEmailOtpRequestError(error: unknown, response: Response, next: NextFunction) {
  if (error instanceof EmailDeliveryNotConfiguredError) {
    response.status(503).json({ error: error.message });
    return;
  }
  if (error instanceof EmailOtpCooldownError) {
    response.status(429).json({ error: error.message });
    return;
  }
  next(error);
}

authRouter.post('/register/request-otp', otpRequestLimiter, async (request, response, next) => {
  const body: unknown = request.body;
  const email = isRecord(body) ? normalizeEmail(body.email) : null;
  if (!email) {
    response.status(400).json({ error: 'Enter a valid email address.' });
    return;
  }

  try {
    if (!(await User.exists({ email }))) await sendEmailOtp(email, 'register');
    response.json({ message: 'If this email can be registered, a verification code has been sent.' });
  } catch (error) {
    handleEmailOtpRequestError(error, response, next);
  }
});

authRouter.post('/register', async (request, response, next) => {
  const body: unknown = request.body;
  if (!isRecord(body)) {
    response.status(400).json({ error: 'Enter your name, email address, password, and verification code.' });
    return;
  }

  const name = typeof body.name === 'string' ? body.name.trim() : '';
  const email = normalizeEmail(body.email);
  const password = typeof body.password === 'string' ? body.password : '';
  const otp = typeof body.otp === 'string' ? body.otp.trim() : '';

  if (name.length < 2 || name.length > 80) {
    response.status(400).json({ error: 'Name must be between 2 and 80 characters.' });
    return;
  }
  if (!email) {
    response.status(400).json({ error: 'Enter a valid email address.' });
    return;
  }
  if (password.length < 8 || password.length > 128) {
    response.status(400).json({ error: 'Password must be between 8 and 128 characters.' });
    return;
  }
  if (!/^\d{6}$/.test(otp)) {
    response.status(400).json({ error: 'Enter the 6-digit email verification code.' });
    return;
  }

  try {
    if (!(await consumeEmailOtp(email, 'register', otp))) {
      response.status(400).json({ error: 'The verification code is invalid or expired. Request a new code and try again.' });
      return;
    }

    const user = await User.create({
      name,
      email,
      passwordHash: await hashPassword(password),
    });

    response.status(201).json({
      token: createAuthToken(user._id.toString()),
      user: publicUser(user),
    });
  } catch (error) {
    if (isRecord(error) && error.code === 11000) {
      response.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }
    next(error);
  }
});

authRouter.post('/password-reset/request-otp', otpRequestLimiter, async (request, response, next) => {
  const body: unknown = request.body;
  const email = isRecord(body) ? normalizeEmail(body.email) : null;
  if (!email) {
    response.status(400).json({ error: 'Enter a valid email address.' });
    return;
  }

  try {
    if (await User.exists({ email })) await sendEmailOtp(email, 'password-reset');
    response.json({ message: 'If an account exists for this email, a password reset code has been sent.' });
  } catch (error) {
    handleEmailOtpRequestError(error, response, next);
  }
});

authRouter.post('/password-reset', async (request, response, next) => {
  const body: unknown = request.body;
  const email = isRecord(body) ? normalizeEmail(body.email) : null;
  const otp = isRecord(body) && typeof body.otp === 'string' ? body.otp.trim() : '';
  const password = isRecord(body) && typeof body.password === 'string' ? body.password : '';

  if (!email || !/^\d{6}$/.test(otp)) {
    response.status(400).json({ error: 'Enter a valid email address and 6-digit verification code.' });
    return;
  }
  if (password.length < 8 || password.length > 128) {
    response.status(400).json({ error: 'Password must be between 8 and 128 characters.' });
    return;
  }

  try {
    if (!(await consumeEmailOtp(email, 'password-reset', otp))) {
      response.status(400).json({ error: 'The verification code is invalid or expired. Request a new code and try again.' });
      return;
    }
    const result = await User.updateOne({ email }, { $set: { passwordHash: await hashPassword(password) } });
    if (result.matchedCount === 0) {
      response.status(400).json({ error: 'The verification code is invalid or expired. Request a new code and try again.' });
      return;
    }
    response.json({ message: 'Your password has been updated. You can now sign in.' });
  } catch (error) {
    next(error);
  }
});

authRouter.post('/login', async (request, response, next) => {
  const body: unknown = request.body;
  const rawIdentifier =
    isRecord(body) && typeof body.identifier === 'string' ? body.identifier : '';
  const identifier = normalizeIdentifier(rawIdentifier);
  const password = isRecord(body) && typeof body.password === 'string' ? body.password : '';
  if (
    !identifier ||
    (identifier.type === 'email' && identifier.value.length > 254) ||
    !password ||
    password.length > 128
  ) {
    response.status(400).json({ error: 'Enter a valid email address or mobile number and password.' });
    return;
  }

  try {
    const user = await User.findOne({ [identifier.type]: identifier.value }).select('+passwordHash');
    if (!user || !(await verifyPassword(password, user.passwordHash))) {
      response.status(401).json({ error: 'Email/mobile number or password is incorrect.' });
      return;
    }

    response.json({
      token: createAuthToken(user._id.toString()),
      user: publicUser(user),
    });
  } catch (error) {
    next(error);
  }
});

authRouter.get('/me', requireAuth, async (_request, response, next) => {
  try {
    const user = await User.findById(response.locals.userId);
    if (!user) {
      response.status(401).json({ error: 'This account is no longer available.' });
      return;
    }
    response.json({ user: publicUser(user) });
  } catch (error) {
    next(error);
  }
});

authRouter.post('/profile/email/request-otp', requireAuth, otpRequestLimiter, async (request, response, next) => {
  const body: unknown = request.body;
  const email = isRecord(body) ? normalizeEmail(body.email) : null;
  if (!email) {
    response.status(400).json({ error: 'Enter a valid email address.' });
    return;
  }

  try {
    const user = await User.findById(response.locals.userId);
    if (!user) {
      response.status(401).json({ error: 'This account is no longer available.' });
      return;
    }
    if (user.email === email) {
      response.status(400).json({ error: 'This is already your current email address.' });
      return;
    }
    if (await User.exists({ email })) {
      response.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }

    await sendEmailOtp(email, 'profile-email-change');
    response.json({ message: 'A verification code has been sent to your new email address.' });
  } catch (error) {
    handleEmailOtpRequestError(error, response, next);
  }
});

authRouter.put('/profile', requireAuth, async (request, response, next) => {
  const body: unknown = request.body;
  if (!isRecord(body)) {
    response.status(400).json({ error: 'Enter your name, email address, and mobile number.' });
    return;
  }

  const name = typeof body.name === 'string' ? body.name.trim() : '';
  const email = normalizeEmail(body.email);
  const mobileInput = typeof body.mobile === 'string' ? body.mobile.trim() : '';
  const mobile = mobileInput ? mobileInput.replace(/[\s-]/g, '') : '';
  const otp = typeof body.otp === 'string' ? body.otp.trim() : '';

  if (name.length < 2 || name.length > 80) {
    response.status(400).json({ error: 'Name must be between 2 and 80 characters.' });
    return;
  }
  if (body.email !== '' && !email) {
    response.status(400).json({ error: 'Enter a valid email address.' });
    return;
  }
  if (mobile && !mobilePattern.test(mobile)) {
    response.status(400).json({ error: 'Enter a valid mobile number.' });
    return;
  }

  try {
    const user = await User.findById(response.locals.userId);
    if (!user) {
      response.status(401).json({ error: 'This account is no longer available.' });
      return;
    }

    if (user.email && !email) {
      response.status(400).json({ error: 'Your account email cannot be removed.' });
      return;
    }
    if (!email && !mobile) {
      response.status(400).json({ error: 'Add an email address or mobile number to keep your account accessible.' });
      return;
    }

    const emailChanged = (user.email ?? '') !== (email ?? '');
    if (emailChanged && !/^\d{6}$/.test(otp)) {
      response.status(400).json({ error: 'Verify your new email address before saving your profile.' });
      return;
    }
    if (emailChanged && await User.exists({ email, _id: { $ne: user._id } })) {
      response.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }
    if (mobile && await User.exists({ mobile, _id: { $ne: user._id } })) {
      response.status(409).json({ error: 'An account with this mobile number already exists.' });
      return;
    }
    if (emailChanged && !(await consumeEmailOtp(email!, 'profile-email-change', otp))) {
      response.status(400).json({ error: 'The verification code is invalid or expired. Request a new code and try again.' });
      return;
    }

    const update: Record<string, unknown> = { name };
    if (email) update.email = email;
    if (mobile) update.mobile = mobile;
    const unset: Record<string, 1> = {};
    if (!mobile) unset.mobile = 1;
    const updatedUser = await User.findByIdAndUpdate(
      user._id,
      { $set: update, ...(Object.keys(unset).length ? { $unset: unset } : {}) },
      { new: true, runValidators: true },
    );
    if (!updatedUser) {
      response.status(401).json({ error: 'This account is no longer available.' });
      return;
    }

    response.json({ user: publicUser(updatedUser) });
  } catch (error) {
    if (isRecord(error) && error.code === 11000) {
      response.status(409).json({ error: 'That email address or mobile number is already in use.' });
      return;
    }
    next(error);
  }
});

export default authRouter;

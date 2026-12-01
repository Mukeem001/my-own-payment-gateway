import { Router } from 'express';
import { requireAuth } from '../middleware/auth.middleware';
import { User } from '../models/user.model';
import { createAuthToken } from '../utils/auth-token';
import { hashPassword, verifyPassword } from '../utils/password';

const authRouter = Router();
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const mobilePattern = /^\+?[0-9\s-]{8,15}$/;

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

authRouter.post('/register', async (request, response, next) => {
  const body: unknown = request.body;
  if (!isRecord(body)) {
    response.status(400).json({ error: 'Enter your name, email or mobile number, and password.' });
    return;
  }

  const name = typeof body.name === 'string' ? body.name.trim() : '';
  const rawIdentifier = typeof body.identifier === 'string' ? body.identifier : '';
  const identifier = normalizeIdentifier(rawIdentifier);
  const password = typeof body.password === 'string' ? body.password : '';

  if (name.length < 2 || name.length > 80) {
    response.status(400).json({ error: 'Name must be between 2 and 80 characters.' });
    return;
  }
  if (!identifier || (identifier.type === 'email' && identifier.value.length > 254)) {
    response.status(400).json({ error: 'Enter a valid email address or mobile number.' });
    return;
  }
  if (password.length < 8 || password.length > 128) {
    response.status(400).json({ error: 'Password must be between 8 and 128 characters.' });
    return;
  }

  try {
    const user = await User.create({
      name,
      ...(identifier.type === 'email' ? { email: identifier.value } : { mobile: identifier.value }),
      passwordHash: await hashPassword(password),
    });

    response.status(201).json({
      token: createAuthToken(user._id.toString()),
      user: publicUser(user),
    });
  } catch (error) {
    if (isRecord(error) && error.code === 11000) {
      response.status(409).json({ error: 'An account with this email or mobile number already exists.' });
      return;
    }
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

export default authRouter;

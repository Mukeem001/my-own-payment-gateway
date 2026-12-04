import type { RequestHandler } from 'express';
import { env } from '../config/env';
import { matchesApkManagementPassword } from '../utils/apk-management';

const failureLimit = 5;
const failureWindowMs = 15 * 60 * 1000;
const failures = new Map<string, { count: number; resetAt: number; blockedUntil: number }>();

function removeExpiredFailures(now: number) {
  for (const [address, attempt] of failures) {
    if (attempt.resetAt <= now && attempt.blockedUntil <= now) failures.delete(address);
  }
}

export const requireApkManagementPassword: RequestHandler = (request, response, next) => {
  if (!env.apkManagementPassword) {
    response.status(503).json({ error: 'APK management is not configured on the server.' });
    return;
  }

  const now = Date.now();
  removeExpiredFailures(now);
  const address = request.ip || request.socket.remoteAddress || 'unknown';
  const attempt = failures.get(address);
  if (attempt?.blockedUntil && attempt.blockedUntil > now) {
    response.setHeader('Retry-After', String(Math.ceil((attempt.blockedUntil - now) / 1000)));
    response.status(429).json({ error: 'Too many incorrect password attempts. Try again later.' });
    return;
  }
  if (attempt && attempt.resetAt <= now) failures.delete(address);

  const provided = request.header('x-apk-management-password') ?? '';
  if (matchesApkManagementPassword(provided, env.apkManagementPassword)) {
    failures.delete(address);
    next();
    return;
  }

  const current = failures.get(address);
  const nextAttempt = current && current.resetAt > now
    ? { count: current.count + 1, resetAt: current.resetAt, blockedUntil: 0 }
    : { count: 1, resetAt: now + failureWindowMs, blockedUntil: 0 };
  if (nextAttempt.count >= failureLimit) {
    nextAttempt.blockedUntil = now + failureWindowMs;
    response.setHeader('Retry-After', String(Math.ceil(failureWindowMs / 1000)));
    failures.set(address, nextAttempt);
    response.status(429).json({ error: 'Too many incorrect password attempts. Try again later.' });
    return;
  }

  if (!failures.has(address) && failures.size >= 10_000) {
    const oldestAddress = failures.keys().next().value;
    if (oldestAddress !== undefined) failures.delete(oldestAddress);
  }
  failures.set(address, nextAttempt);
  response.status(401).json({ error: 'The management password is incorrect.' });
};

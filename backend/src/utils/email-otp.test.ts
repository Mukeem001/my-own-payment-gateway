import assert from 'node:assert/strict';
import test from 'node:test';
import { generateEmailOtp, hashEmailOtp } from './email-otp';

test('email OTPs are six-digit numeric codes', () => {
  assert.match(generateEmailOtp(), /^\d{6}$/);
});

test('email OTP hashes are stable and scoped to email, purpose, and secret', () => {
  const hash = hashEmailOtp('user@example.com', 'register', '123456', 'test-secret');
  assert.equal(hashEmailOtp('user@example.com', 'register', '123456', 'test-secret'), hash);
  assert.notEqual(hashEmailOtp('other@example.com', 'register', '123456', 'test-secret'), hash);
  assert.notEqual(hashEmailOtp('user@example.com', 'password-reset', '123456', 'test-secret'), hash);
  assert.notEqual(hashEmailOtp('user@example.com', 'profile-email-change', '123456', 'test-secret'), hash);
  assert.notEqual(hashEmailOtp('user@example.com', 'register', '123456', 'other-secret'), hash);
});

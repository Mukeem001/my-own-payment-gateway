import assert from 'node:assert/strict';
import test from 'node:test';
import {
  hasCompleteApkUrlCoverage,
  matchesApkManagementPassword,
  parseApkUpdateUrl,
  parseApkVersionCode,
  parseApkVersionName,
} from './apk-management';

test('management password comparison matches only the configured password', () => {
  assert.equal(matchesApkManagementPassword('example-password', 'example-password'), true);
  assert.equal(matchesApkManagementPassword('wrong-password', 'example-password'), false);
  assert.equal(matchesApkManagementPassword('', ''), false);
});

test('APK update URLs must be HTTPS and exclude credentials and fragments', () => {
  assert.equal(parseApkUpdateUrl(''), null);
  assert.equal(parseApkUpdateUrl(' https://example.com/app.apk '), 'https://example.com/app.apk');
  assert.throws(() => parseApkUpdateUrl('http://example.com/app.apk'), /must use HTTPS/);
  assert.throws(() => parseApkUpdateUrl('https://user:pass@example.com/app.apk'), /cannot include credentials/);
  assert.throws(() => parseApkUpdateUrl('https://example.com/app.apk#download'), /cannot include credentials/);
});

test('complete APK URLs make the uploaded file unnecessary', () => {
  assert.equal(hasCompleteApkUrlCoverage('https://example.com/universal.apk', null, null), true);
  assert.equal(
    hasCompleteApkUrlCoverage(null, 'https://example.com/arm64.apk', 'https://example.com/armv7.apk'),
    true,
  );
  assert.equal(hasCompleteApkUrlCoverage(null, 'https://example.com/arm64.apk', null), false);
  assert.equal(hasCompleteApkUrlCoverage(null, null, null), false);
});

test('release versions require a positive integer code and a stable three-part name', () => {
  assert.equal(parseApkVersionCode('12'), 12);
  assert.equal(parseApkVersionName(' 1.2.3 '), '1.2.3');
  assert.throws(() => parseApkVersionCode('1.5'), /positive whole number/);
  assert.throws(() => parseApkVersionCode('0'), /positive whole number/);
  assert.throws(() => parseApkVersionCode(Number.MAX_SAFE_INTEGER + 1), /positive whole number/);
  assert.throws(() => parseApkVersionName('v1.2.3'), /major\.minor\.patch/);
  assert.throws(() => parseApkVersionName('1.02.3'), /major\.minor\.patch/);
});

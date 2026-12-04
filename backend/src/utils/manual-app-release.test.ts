import assert from 'node:assert/strict';
import test from 'node:test';
import { mapManualAppRelease } from './manual-app-release';

const createdAt = new Date('2026-02-20T12:00:00.000Z');

test('manual release maps to the existing updater contract and uses the stored APK URL', () => {
  assert.deepEqual(
    mapManualAppRelease({
      versionName: '1.2.3',
      notes: 'Bug fixes',
      updateUrl: '',
      arm64UpdateUrl: '',
      armv7UpdateUrl: '',
      fileId: { toString: () => '65f000000000000000000001' },
      createdAt,
    }, 'https://api.example.com'),
    {
      version: '1.2.3',
      name: 'Pay Gateway 1.2.3',
      notes: 'Bug fixes',
      publishedAt: '2026-02-20T12:00:00.000Z',
      arm64ApkUrl: 'https://api.example.com/api/apk-management/files/65f000000000000000000001',
      armv7ApkUrl: 'https://api.example.com/api/apk-management/files/65f000000000000000000001',
    },
  );
});

test('architecture-specific update URLs override the universal APK URL', () => {
  const result = mapManualAppRelease({
    versionName: '1.2.4',
    notes: '',
    updateUrl: 'https://example.com/universal.apk',
    arm64UpdateUrl: 'https://example.com/arm64.apk',
    armv7UpdateUrl: '',
    createdAt,
  }, 'https://api.example.com');

  assert.equal(result.arm64ApkUrl, 'https://example.com/arm64.apk');
  assert.equal(result.armv7ApkUrl, 'https://example.com/universal.apk');
});

test('manual release without a universal file does not invent an architecture URL', () => {
  const result = mapManualAppRelease({
    versionName: '1.2.5',
    notes: '',
    updateUrl: '',
    arm64UpdateUrl: 'https://example.com/arm64.apk',
    armv7UpdateUrl: '',
    createdAt,
  }, 'https://api.example.com');

  assert.equal(result.arm64ApkUrl, 'https://example.com/arm64.apk');
  assert.equal(result.armv7ApkUrl, null);
});

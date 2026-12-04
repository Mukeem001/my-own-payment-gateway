import { createHash, timingSafeEqual } from 'node:crypto';

export function parseApkVersionCode(value: unknown) {
  if (typeof value !== 'string' && typeof value !== 'number') {
    throw new Error('Version code must be a positive whole number.');
  }
  const versionCode = Number(value);
  if (!Number.isSafeInteger(versionCode) || versionCode < 1) {
    throw new Error('Version code must be a positive whole number.');
  }
  return versionCode;
}

export function parseApkVersionName(value: unknown) {
  if (typeof value !== 'string') {
    throw new Error('Version name must use the format major.minor.patch.');
  }
  const versionName = value.trim();
  if (!/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(versionName)) {
    throw new Error('Version name must use the format major.minor.patch.');
  }
  return versionName;
}

export function matchesApkManagementPassword(provided: string, configured: string) {
  if (!configured || provided.length > 128) return false;
  const expected = createHash('sha256').update(configured, 'utf8').digest();
  const actual = createHash('sha256').update(provided, 'utf8').digest();
  return timingSafeEqual(actual, expected);
}

export function parseApkUpdateUrl(value: string) {
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (trimmed.length > 2048) throw new Error('Update URL must be at most 2048 characters.');

  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    throw new Error('Update URL must be a valid HTTPS link.');
  }

  if (url.protocol !== 'https:' || url.username || url.password || url.hash) {
    throw new Error('Update URL must use HTTPS and cannot include credentials or a fragment.');
  }
  const normalized = url.toString();
  if (normalized.length > 2048) throw new Error('Update URL must be at most 2048 characters.');
  return normalized;
}

export function hasCompleteApkUrlCoverage(
  updateUrl: string | null,
  arm64UpdateUrl: string | null,
  armv7UpdateUrl: string | null,
) {
  return Boolean(updateUrl || (arm64UpdateUrl && armv7UpdateUrl));
}

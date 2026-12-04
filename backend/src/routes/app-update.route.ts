import { Router } from 'express';
import {
  parseGitHubAppRelease,
  parseGitHubLatestReleaseTag,
  type AppUpdateRelease,
} from '../utils/github-app-release';
import { ApkRelease } from '../models/apk-release.model';
import { env } from '../config/env';
import { mapManualAppRelease } from '../utils/manual-app-release';

const appUpdateRouter = Router();
const releaseUrl = 'https://api.github.com/repos/Mukeem001/my-own-payment-gateway/releases/latest';
const latestReleasePageUrl = 'https://github.com/Mukeem001/my-own-payment-gateway/releases/latest';
const releaseDownloadBaseUrl = 'https://github.com/Mukeem001/my-own-payment-gateway/releases/download';
const cacheDurationMs = 5 * 60 * 1000;

let cachedRelease: { expiresAt: number; value: AppUpdateRelease | null } | null = null;
let pendingReleaseRequest: Promise<AppUpdateRelease | null> | null = null;

async function loadLatestReleaseFromRedirect(): Promise<AppUpdateRelease | null> {
  const response = await fetch(latestReleasePageUrl, {
    method: 'HEAD',
    redirect: 'manual',
    headers: { 'User-Agent': 'Pay-Gateway-App-Updater' },
    signal: AbortSignal.timeout(8_000),
  });

  if (response.status === 404) return null;
  if (response.status !== 302) {
    throw new Error(`GitHub latest release redirect failed with status ${response.status}.`);
  }

  const tagName = parseGitHubLatestReleaseTag(response.headers.get('location'));
  const releaseUrlForTag = `${releaseDownloadBaseUrl}/${tagName}`;
  const [arm64ApkUrl, armv7ApkUrl] = await Promise.all([
    checkReleaseAssetUrl(`${releaseUrlForTag}/app-release.apk`),
    checkReleaseAssetUrl(`${releaseUrlForTag}/app-armeabi-v7a-release.apk`),
  ]);

  return parseGitHubAppRelease({
    tag_name: tagName,
    name: `Pay Gateway ${tagName.replace(/^v/, '')}`,
    body: '',
    assets: [
      ...(arm64ApkUrl ? [{ name: 'app-release.apk', browser_download_url: arm64ApkUrl }] : []),
      ...(armv7ApkUrl
        ? [{ name: 'app-armeabi-v7a-release.apk', browser_download_url: armv7ApkUrl }]
        : []),
    ],
  });
}

async function checkReleaseAssetUrl(url: string): Promise<string | null> {
  const response = await fetch(url, {
    method: 'HEAD',
    redirect: 'manual',
    headers: { 'User-Agent': 'Pay-Gateway-App-Updater' },
    signal: AbortSignal.timeout(8_000),
  });

  if (response.status === 404) return null;
  if (!response.ok && (response.status < 300 || response.status >= 400)) {
    throw new Error(`GitHub release asset check failed with status ${response.status}.`);
  }
  return url;
}

async function loadLatestRelease(): Promise<AppUpdateRelease | null> {
  const response = await fetch(releaseUrl, {
    headers: {
      Accept: 'application/vnd.github+json',
      'User-Agent': 'Pay-Gateway-App-Updater',
    },
    signal: AbortSignal.timeout(8_000),
  });

  if (response.status === 404) return null;
  if (response.status === 403) return loadLatestReleaseFromRedirect();
  if (!response.ok) {
    throw new Error(`GitHub release lookup failed with status ${response.status}.`);
  }

  return parseGitHubAppRelease(await response.json() as unknown);
}

async function getLatestRelease() {
  if (cachedRelease && cachedRelease.expiresAt > Date.now()) {
    return cachedRelease.value;
  }

  if (!pendingReleaseRequest) {
    pendingReleaseRequest = loadLatestRelease();
  }

  const request = pendingReleaseRequest;
  try {
    const release = await request;
    cachedRelease = { expiresAt: Date.now() + cacheDurationMs, value: release };
    return release;
  } finally {
    if (pendingReleaseRequest === request) pendingReleaseRequest = null;
  }
}

appUpdateRouter.get('/', async (_request, response, next) => {
  try {
    const manualRelease = await ApkRelease.findOne({ isActive: true })
      .sort({ versionCode: -1 })
      .lean();
    if (manualRelease) {
      response.json(mapManualAppRelease(manualRelease, env.publicApiUrl));
      return;
    }
    response.json(await getLatestRelease());
  } catch (error) {
    next(error);
  }
});

export default appUpdateRouter;

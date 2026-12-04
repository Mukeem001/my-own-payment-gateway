import { Router } from 'express';
import { parseGitHubAppRelease, type AppUpdateRelease } from '../utils/github-app-release';

const appUpdateRouter = Router();
const releaseUrl = 'https://api.github.com/repos/Mukeem001/my-own-payment-gateway/releases/latest';
const cacheDurationMs = 5 * 60 * 1000;

let cachedRelease: { expiresAt: number; value: AppUpdateRelease | null } | null = null;
let pendingReleaseRequest: Promise<AppUpdateRelease | null> | null = null;

async function loadLatestRelease(): Promise<AppUpdateRelease | null> {
  const response = await fetch(releaseUrl, {
    headers: {
      Accept: 'application/vnd.github+json',
      'User-Agent': 'Pay-Gateway-App-Updater',
    },
    signal: AbortSignal.timeout(8_000),
  });

  if (response.status === 404) return null;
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
    response.json(await getLatestRelease());
  } catch (error) {
    next(error);
  }
});

export default appUpdateRouter;

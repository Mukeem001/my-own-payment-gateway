export type AppUpdateRelease = {
  version: string;
  name: string;
  notes: string;
  publishedAt: string | null;
  arm64ApkUrl: string | null;
  armv7ApkUrl: string | null;
};

const releaseAssetNames = {
  arm64ApkUrl: 'app-release.apk',
  armv7ApkUrl: 'app-armeabi-v7a-release.apk',
} as const;

export function parseGitHubLatestReleaseTag(location: string | null) {
  if (!location) {
    throw new Error('GitHub did not redirect to a latest release tag.');
  }

  const url = new URL(location, 'https://github.com');
  const releaseTagPrefix = '/mukeem001/my-own-payment-gateway/releases/tag/';
  if (
    url.protocol !== 'https:' ||
    url.hostname !== 'github.com' ||
    url.search ||
    url.hash ||
    !url.pathname.toLowerCase().startsWith(releaseTagPrefix)
  ) {
    throw new Error('GitHub returned an untrusted latest release redirect.');
  }

  const tag = url.pathname.slice(releaseTagPrefix.length);
  if (!tag || tag.includes('/')) {
    throw new Error('GitHub returned an invalid latest release tag.');
  }

  return tag;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function releaseAssetUrl(assets: unknown[], expectedName: string) {
  const asset = assets.find((candidate) => isRecord(candidate) && candidate.name === expectedName);
  if (!asset) return null;
  if (!isRecord(asset) || typeof asset.browser_download_url !== 'string') {
    throw new Error(`GitHub release asset "${expectedName}" has no download URL.`);
  }

  const url = new URL(asset.browser_download_url);
  if (
    url.protocol !== 'https:' ||
    url.hostname !== 'github.com' ||
    !url.pathname.toLowerCase().startsWith('/mukeem001/my-own-payment-gateway/releases/download/') ||
    !url.pathname.toLowerCase().endsWith(`/${expectedName.toLowerCase()}`)
  ) {
    throw new Error(`GitHub release asset "${expectedName}" has an untrusted download URL.`);
  }

  return url.toString();
}

export function parseGitHubAppRelease(value: unknown): AppUpdateRelease {
  if (!isRecord(value) || typeof value.tag_name !== 'string') {
    throw new Error('GitHub returned an invalid app release.');
  }

  const version = value.tag_name.replace(/^v/, '');
  if (!/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(version)) {
    throw new Error('The latest GitHub release tag must use a stable semantic version such as v1.2.3.');
  }

  const assets = Array.isArray(value.assets) ? value.assets : [];
  return {
    version,
    name: typeof value.name === 'string' && value.name.trim() ? value.name.trim() : `Pay Gateway ${version}`,
    notes: typeof value.body === 'string' ? value.body.slice(0, 4000) : '',
    publishedAt: typeof value.published_at === 'string' ? value.published_at : null,
    arm64ApkUrl: releaseAssetUrl(assets, releaseAssetNames.arm64ApkUrl),
    armv7ApkUrl: releaseAssetUrl(assets, releaseAssetNames.armv7ApkUrl),
  };
}

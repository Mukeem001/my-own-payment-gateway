import assert from 'node:assert/strict';
import test from 'node:test';
import { parseGitHubAppRelease, parseGitHubLatestReleaseTag } from './github-app-release';

const releaseUrl = 'https://github.com/Mukeem001/my-own-payment-gateway/releases/download/v1.2.3';

test('parses stable app release metadata and both supported APK assets', () => {
  const release = parseGitHubAppRelease({
    tag_name: 'v1.2.3',
    name: 'Pay Gateway 1.2.3',
    body: 'Stability fixes.',
    published_at: '2026-12-01T10:00:00Z',
    assets: [
      { name: 'app-release.apk', browser_download_url: `${releaseUrl}/app-release.apk` },
      { name: 'app-armeabi-v7a-release.apk', browser_download_url: `${releaseUrl}/app-armeabi-v7a-release.apk` },
    ],
  });

  assert.deepEqual(release, {
    version: '1.2.3',
    name: 'Pay Gateway 1.2.3',
    notes: 'Stability fixes.',
    publishedAt: '2026-12-01T10:00:00Z',
    arm64ApkUrl: `${releaseUrl}/app-release.apk`,
    armv7ApkUrl: `${releaseUrl}/app-armeabi-v7a-release.apk`,
  });
});

test('allows an APK to be absent but rejects non-stable version tags', () => {
  assert.equal(parseGitHubAppRelease({ tag_name: '1.2.3', assets: [] }).arm64ApkUrl, null);
  assert.throws(
    () => parseGitHubAppRelease({ tag_name: 'v1.2.3-beta.1', assets: [] }),
    /stable semantic version/,
  );
});

test('rejects release APK download URLs outside the project GitHub releases', () => {
  assert.throws(
    () => parseGitHubAppRelease({
      tag_name: 'v1.2.3',
      assets: [{ name: 'app-release.apk', browser_download_url: 'https://attacker.example/app-release.apk' }],
    }),
    /untrusted download URL/,
  );
});

test('parses the tag from GitHub latest-release redirects', () => {
  assert.equal(
    parseGitHubLatestReleaseTag('https://github.com/Mukeem001/my-own-payment-gateway/releases/tag/v1.0.6'),
    'v1.0.6',
  );
});

test('rejects missing and untrusted latest-release redirects', () => {
  assert.throws(() => parseGitHubLatestReleaseTag(null), /did not redirect/);
  assert.throws(
    () => parseGitHubLatestReleaseTag('https://attacker.example/releases/tag/v1.0.6'),
    /untrusted latest release redirect/,
  );
  assert.throws(
    () => parseGitHubLatestReleaseTag('https://github.com/other/repo/releases/tag/v1.0.6'),
    /untrusted latest release redirect/,
  );
});

import type { AppUpdateRelease } from './github-app-release';

type ManualRelease = {
  versionName: string;
  notes: string;
  updateUrl: string;
  arm64UpdateUrl: string;
  armv7UpdateUrl: string;
  fileId?: { toString(): string };
  createdAt: Date;
};

export function mapManualAppRelease(
  release: ManualRelease,
  publicApiUrl: string,
): AppUpdateRelease {
  const uploadedFileUrl = release.fileId
    ? `${publicApiUrl}/api/apk-management/files/${release.fileId.toString()}`
    : null;
  const universalUrl = release.updateUrl || uploadedFileUrl;

  return {
    version: release.versionName,
    name: `Pay Gateway ${release.versionName}`,
    notes: release.notes,
    publishedAt: release.createdAt.toISOString(),
    arm64ApkUrl: release.arm64UpdateUrl || universalUrl,
    armv7ApkUrl: release.armv7UpdateUrl || universalUrl,
  };
}

import { createReadStream } from 'node:fs';
import { open, rm } from 'node:fs/promises';
import { basename } from 'node:path';
import { tmpdir } from 'node:os';
import { randomUUID } from 'node:crypto';
import { pipeline } from 'node:stream/promises';
import { ObjectId } from 'mongodb';
import { Router, type NextFunction, type Request, type Response } from 'express';
import multer from 'multer';
import { ApkRelease } from '../models/apk-release.model';
import { requireApkManagementPassword } from '../middleware/apk-management.middleware';
import { deleteApkFile, readApkFile, storeApkFile } from '../services/apk-storage.service';
import {
  hasCompleteApkUrlCoverage,
  parseApkUpdateUrl,
  parseApkVersionCode,
  parseApkVersionName,
} from '../utils/apk-management';
import { env } from '../config/env';

const apkManagementRouter = Router();
const maxApkSize = 100 * 1024 * 1024;
const uploadApk = multer({
  storage: multer.diskStorage({
    destination: tmpdir(),
    filename: (_request, _file, callback) => callback(null, `${randomUUID()}.apk`),
  }),
  limits: { fileSize: maxApkSize, files: 1, fields: 6, fieldSize: 4096 },
});

function isDuplicateKeyError(error: unknown) {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === 11000;
}

function makeReleaseResponse(release: {
  _id: ObjectId;
  versionCode: number;
  versionName: string;
  notes: string;
  updateUrl: string;
  arm64UpdateUrl: string;
  armv7UpdateUrl: string;
  fileId?: ObjectId;
  fileName: string;
  fileSize: number;
  isActive: boolean;
  createdAt: Date;
}) {
  const fileUrl = release.fileId
    ? `${env.publicApiUrl}/api/apk-management/files/${release.fileId.toString()}`
    : '';
  return {
    id: release._id.toString(),
    versionCode: release.versionCode,
    versionName: release.versionName,
    notes: release.notes,
    updateUrl: release.updateUrl,
    arm64UpdateUrl: release.arm64UpdateUrl,
    armv7UpdateUrl: release.armv7UpdateUrl,
    fileName: release.fileName,
    fileSize: release.fileSize,
    isActive: release.isActive,
    createdAt: release.createdAt.toISOString(),
    downloadUrl: release.updateUrl || fileUrl || release.arm64UpdateUrl || release.armv7UpdateUrl,
  };
}

async function hasApkZipHeader(filePath: string) {
  const file = await open(filePath, 'r');
  try {
    const header = Buffer.alloc(4);
    const { bytesRead } = await file.read(header, 0, header.length, 0);
    return bytesRead === 4 && header[0] === 0x50 && header[1] === 0x4b;
  } finally {
    await file.close();
  }
}

async function removeTemporaryFile(filePath: string) {
  try {
    await rm(filePath, { force: true });
  } catch (error) {
    console.warn('Could not remove a temporary APK upload.', error);
  }
}

async function createRelease(request: Request, response: Response, next: NextFunction) {
  const uploadedFile = request.file;
  let gridFsFileId: ObjectId | undefined;
  let releaseSaved = false;

  try {
    const notes = typeof request.body.notes === 'string' ? request.body.notes.trim() : '';
    let versionCode: number;
    let versionName: string;

    try {
      versionCode = parseApkVersionCode(request.body.versionCode);
      versionName = parseApkVersionName(request.body.versionName);
    } catch (error) {
      response.status(400).json({ error: error instanceof Error ? error.message : 'Invalid version.' });
      return;
    }
    if (notes.length > 4000) {
      response.status(400).json({ error: 'Release notes must be at most 4000 characters.' });
      return;
    }
    if (await ApkRelease.exists({ versionCode })) {
      response.status(409).json({ error: 'That version code already exists.' });
      return;
    }

    let updateUrl: string | null;
    let arm64UpdateUrl: string | null;
    let armv7UpdateUrl: string | null;
    try {
      updateUrl = parseApkUpdateUrl(
        typeof request.body.updateUrl === 'string' ? request.body.updateUrl : '',
      );
      arm64UpdateUrl = parseApkUpdateUrl(
        typeof request.body.arm64UpdateUrl === 'string' ? request.body.arm64UpdateUrl : '',
      );
      armv7UpdateUrl = parseApkUpdateUrl(
        typeof request.body.armv7UpdateUrl === 'string' ? request.body.armv7UpdateUrl : '',
      );
    } catch (error) {
      response.status(400).json({ error: error instanceof Error ? error.message : 'Invalid update URL.' });
      return;
    }

    if (!uploadedFile && !updateUrl && !arm64UpdateUrl && !armv7UpdateUrl) {
      response.status(400).json({ error: 'Upload an APK or provide at least one HTTPS update URL.' });
      return;
    }
    const storedFile = uploadedFile && !hasCompleteApkUrlCoverage(
      updateUrl,
      arm64UpdateUrl,
      armv7UpdateUrl,
    )
      ? uploadedFile
      : undefined;
    if (storedFile) {
      if (!/\.apk$/i.test(storedFile.originalname)) {
        response.status(400).json({ error: 'The uploaded file must have an .apk extension.' });
        return;
      }
      if (!(await hasApkZipHeader(storedFile.path))) {
        response.status(400).json({ error: 'The uploaded file must be a ZIP-based APK file.' });
        return;
      }
      gridFsFileId = await storeApkFile(
        storedFile.path,
        `${versionName}.apk`,
        { versionCode, versionName },
      );
    }

    const release = await ApkRelease.create({
      versionCode,
      versionName,
      notes,
      updateUrl: updateUrl ?? '',
      arm64UpdateUrl: arm64UpdateUrl ?? '',
      armv7UpdateUrl: armv7UpdateUrl ?? '',
      fileId: gridFsFileId,
      fileName: storedFile ? basename(storedFile.originalname).slice(0, 255) : '',
      fileSize: storedFile?.size ?? 0,
      isActive: false,
    });
    releaseSaved = true;

    await ApkRelease.updateMany({ isActive: true }, { $set: { isActive: false } });
    release.isActive = true;
    await release.save();
    response.status(201).json({ release: makeReleaseResponse(release) });
  } catch (error) {
    if (gridFsFileId && !releaseSaved) {
      try {
        await deleteApkFile(gridFsFileId);
      } catch (cleanupError) {
        console.warn('Could not remove an unreferenced APK from GridFS.', cleanupError);
      }
    }
    if (isDuplicateKeyError(error)) {
      response.status(409).json({ error: 'That version code already exists.' });
      return;
    }
    next(error);
  } finally {
    if (uploadedFile) await removeTemporaryFile(uploadedFile.path);
  }
}

function receiveApkUpload(request: Request, response: Response, next: NextFunction) {
  uploadApk.single('apkFile')(request, response, (error: unknown) => {
    if (error instanceof multer.MulterError) {
      response.status(error.code === 'LIMIT_FILE_SIZE' ? 413 : 400).json({
        error: error.code === 'LIMIT_FILE_SIZE'
          ? 'APK files must be 100 MB or smaller.'
          : 'The upload must contain one APK and valid form fields.',
      });
      return;
    }
    if (error) {
      next(error);
      return;
    }
    void createRelease(request, response, next);
  });
}

apkManagementRouter.get('/status', (_request, response) => {
  response.json({ configured: Boolean(env.apkManagementPassword) });
});

apkManagementRouter.get('/apks', requireApkManagementPassword, async (_request, response, next) => {
  try {
    const releases = await ApkRelease.find().sort({ versionCode: -1 }).lean();
    response.json({ apks: releases.map((release) => makeReleaseResponse(release)) });
  } catch (error) {
    next(error);
  }
});

apkManagementRouter.patch(
  '/apks/:id',
  requireApkManagementPassword,
  async (request, response, next) => {
    try {
      const releaseId = request.params.id;
      if (typeof releaseId !== 'string' || !/^[a-f\d]{24}$/i.test(releaseId)) {
        response.status(400).json({ error: 'Invalid release ID.' });
        return;
      }

      const release = await ApkRelease.findById(releaseId);
      if (!release) {
        response.status(404).json({ error: 'Release not found.' });
        return;
      }

      const body = (request.body ?? {}) as Record<string, unknown>;
      const parseEditedUrl = (field: string, currentValue: string) => {
        const value = body[field];
        if (value === undefined) return currentValue;
        if (typeof value !== 'string') throw new Error('Update URL must be text.');
        return parseApkUpdateUrl(value) ?? '';
      };
      let updateUrl: string;
      let arm64UpdateUrl: string;
      let armv7UpdateUrl: string;
      let notes = release.notes;

      try {
        updateUrl = parseEditedUrl('updateUrl', release.updateUrl);
        arm64UpdateUrl = parseEditedUrl('arm64UpdateUrl', release.arm64UpdateUrl);
        armv7UpdateUrl = parseEditedUrl('armv7UpdateUrl', release.armv7UpdateUrl);
      } catch (error) {
        response.status(400).json({ error: error instanceof Error ? error.message : 'Invalid update URL.' });
        return;
      }

      if (body.notes !== undefined) {
        if (typeof body.notes !== 'string' || body.notes.trim().length > 4000) {
          response.status(400).json({ error: 'Release notes must be at most 4000 characters.' });
          return;
        }
        notes = body.notes.trim();
      }
      if (!release.fileId && !updateUrl && !arm64UpdateUrl && !armv7UpdateUrl) {
        response.status(400).json({ error: 'Keep an APK file or at least one HTTPS update URL.' });
        return;
      }

      release.updateUrl = updateUrl;
      release.arm64UpdateUrl = arm64UpdateUrl;
      release.armv7UpdateUrl = armv7UpdateUrl;
      release.notes = notes;
      await release.save();
      response.json({ release: makeReleaseResponse(release) });
    } catch (error) {
      next(error);
    }
  },
);

apkManagementRouter.post('/apks', requireApkManagementPassword, receiveApkUpload);

apkManagementRouter.delete(
  '/apks/:id',
  requireApkManagementPassword,
  async (request, response, next) => {
    try {
      const releaseId = request.params.id;
      if (typeof releaseId !== 'string' || !/^[a-f\d]{24}$/i.test(releaseId)) {
        response.status(400).json({ error: 'Invalid release ID.' });
        return;
      }

      const release = await ApkRelease.findById(releaseId);
      if (!release) {
        response.status(404).json({ error: 'Release not found.' });
        return;
      }
      if (release.fileId) await deleteApkFile(new ObjectId(release.fileId.toString()));
      await release.deleteOne();
      response.json({ success: true });
    } catch (error) {
      next(error);
    }
  },
);

apkManagementRouter.get('/files/:id', async (request, response, next) => {
  try {
    const fileId = request.params.id;
    if (typeof fileId !== 'string' || !/^[a-f\d]{24}$/i.test(fileId)) {
      response.status(404).json({ error: 'APK file not found.' });
      return;
    }

    const objectId = new ObjectId(fileId);
    const release = await ApkRelease.findOne({ fileId: objectId }).lean();
    if (!release) {
      response.status(404).json({ error: 'APK file not found.' });
      return;
    }

    response.setHeader('Content-Type', 'application/vnd.android.package-archive');
    response.setHeader('Content-Length', String(release.fileSize));
    response.setHeader(
      'Content-Disposition',
      `attachment; filename="pay-gateway-${release.versionName}.apk"`,
    );
    await pipeline(readApkFile(objectId), response);
  } catch (error) {
    if (response.headersSent) {
      console.error('APK download stream failed after response began.', error);
      response.destroy();
      return;
    }
    next(error);
  }
});

export default apkManagementRouter;

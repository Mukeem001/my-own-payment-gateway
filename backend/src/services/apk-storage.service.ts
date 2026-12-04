import { createReadStream } from 'node:fs';
import { pipeline } from 'node:stream/promises';
import { GridFSBucket, ObjectId } from 'mongodb';
import mongoose from 'mongoose';

const bucketName = 'appApks';

function getBucket() {
  const database = mongoose.connection.db;
  if (!database) throw new Error('MongoDB is not connected.');
  return new GridFSBucket(database, { bucketName });
}

export async function storeApkFile(
  filePath: string,
  fileName: string,
  metadata: { versionCode: number; versionName: string },
) {
  const bucket = getBucket();
  const fileId = new ObjectId();
  const upload = bucket.openUploadStreamWithId(fileId, fileName, {
    metadata,
  });

  try {
    await pipeline(createReadStream(filePath), upload);
    return fileId;
  } catch (error) {
    await bucket.delete(fileId).catch((cleanupError: unknown) => {
      console.warn('Could not remove the incomplete APK upload from GridFS.', cleanupError);
    });
    throw error;
  }
}

export async function deleteApkFile(fileId: ObjectId) {
  await getBucket().delete(fileId);
}

export function readApkFile(fileId: ObjectId) {
  return getBucket().openDownloadStream(fileId);
}

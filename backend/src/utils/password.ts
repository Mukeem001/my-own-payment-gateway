import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';

const KEY_LENGTH = 64;

function deriveKey(password: string, salt: Buffer) {
  return new Promise<Buffer>((resolve, reject) => {
    scrypt(password, salt, KEY_LENGTH, (error, key) => {
      if (error) reject(error);
      else resolve(key);
    });
  });
}

export async function hashPassword(password: string) {
  const salt = randomBytes(16);
  const hash = await deriveKey(password, salt);
  return `scrypt$${salt.toString('hex')}$${hash.toString('hex')}`;
}

export async function verifyPassword(password: string, storedHash: string) {
  const [algorithm, saltHex, hashHex] = storedHash.split('$');
  if (
    algorithm !== 'scrypt' ||
    !saltHex ||
    !/^[a-f0-9]{32}$/i.test(saltHex) ||
    !hashHex ||
    !/^[a-f0-9]{128}$/i.test(hashHex)
  ) {
    return false;
  }

  const expectedHash = Buffer.from(hashHex, 'hex');
  const actualHash = await deriveKey(password, Buffer.from(saltHex, 'hex'));
  return timingSafeEqual(actualHash, expectedHash);
}

import { createHmac, timingSafeEqual } from 'node:crypto';
import { env } from '../config/env';

const TOKEN_LIFETIME_SECONDS = 60 * 60 * 24 * 7;

type TokenPayload = {
  sub: string;
  exp: number;
};

function sign(value: string) {
  return createHmac('sha256', env.authTokenSecret).update(value).digest('base64url');
}

export function createAuthToken(userId: string) {
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const payload = Buffer.from(
    JSON.stringify({ sub: userId, exp: Math.floor(Date.now() / 1000) + TOKEN_LIFETIME_SECONDS }),
  ).toString('base64url');
  const content = `${header}.${payload}`;
  return `${content}.${sign(content)}`;
}

export function verifyAuthToken(token: string): TokenPayload | null {
  const [header, payload, signature, extra] = token.split('.');
  if (!header || !payload || !signature || extra) return null;

  const content = `${header}.${payload}`;
  const expectedSignature = Buffer.from(sign(content), 'base64url');
  const receivedSignature = Buffer.from(signature, 'base64url');
  if (
    expectedSignature.length !== receivedSignature.length ||
    !timingSafeEqual(expectedSignature, receivedSignature)
  ) {
    return null;
  }

  try {
    const parsedHeader: unknown = JSON.parse(Buffer.from(header, 'base64url').toString('utf8'));
    const parsedPayload: unknown = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (
      typeof parsedHeader !== 'object' ||
      parsedHeader === null ||
      !('alg' in parsedHeader) ||
      parsedHeader.alg !== 'HS256' ||
      typeof parsedPayload !== 'object' ||
      parsedPayload === null ||
      !('sub' in parsedPayload) ||
      typeof parsedPayload.sub !== 'string' ||
      !('exp' in parsedPayload) ||
      typeof parsedPayload.exp !== 'number' ||
      parsedPayload.exp <= Math.floor(Date.now() / 1000)
    ) {
      return null;
    }

    return { sub: parsedPayload.sub, exp: parsedPayload.exp };
  } catch {
    return null;
  }
}

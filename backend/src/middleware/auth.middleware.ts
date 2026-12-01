import type { RequestHandler } from 'express';
import { verifyAuthToken } from '../utils/auth-token';

export const requireAuth: RequestHandler = (request, response, next) => {
  const authorization = request.header('authorization');
  const match = authorization?.match(/^Bearer\s+(\S+)$/i);
  const payload = match ? verifyAuthToken(match[1]) : null;

  if (!payload) {
    response.status(401).json({ error: 'A valid authentication token is required.' });
    return;
  }

  response.locals.userId = payload.sub;
  next();
};

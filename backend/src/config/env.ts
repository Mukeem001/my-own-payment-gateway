import 'dotenv/config';
import { parseWebsiteOrderAutoConfirmMatches } from '../utils/website-order-auto-confirm';

const port = Number(process.env.PORT ?? 4000);
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error('PORT must be an integer between 1 and 65535.');
}

const mongoUri = process.env.MONGODB_URI?.trim();
if (!mongoUri) {
  throw new Error('MONGODB_URI is required. Copy .env.example to .env and configure MongoDB.');
}

const authTokenSecret = process.env.AUTH_TOKEN_SECRET;
if (!authTokenSecret || Buffer.byteLength(authTokenSecret, 'utf8') < 32) {
  throw new Error('AUTH_TOKEN_SECRET must contain at least 32 characters.');
}

const corsOrigins = (
  process.env.CORS_ORIGINS ?? 'http://localhost:8081,http://localhost:8082'
)
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

const upiMerchantVpa = process.env.UPI_MERCHANT_VPA?.trim() ?? '';
const upiMerchantName = process.env.UPI_MERCHANT_NAME?.trim() ?? 'Pay Gateway';
const merchantApiKey = process.env.MERCHANT_API_KEY?.trim() ?? '';
const merchantUserId = process.env.MERCHANT_USER_ID?.trim() ?? '';
const websiteOrderAutoConfirmMatches = parseWebsiteOrderAutoConfirmMatches(
  process.env.WEBSITE_ORDER_AUTO_CONFIRM_MATCHES,
  process.env.NODE_ENV,
);

if (merchantApiKey && Buffer.byteLength(merchantApiKey, 'utf8') < 32) {
  throw new Error('MERCHANT_API_KEY must contain at least 32 characters when configured.');
}
if (merchantUserId && !/^[a-f\d]{24}$/i.test(merchantUserId)) {
  throw new Error('MERCHANT_USER_ID must be a valid MongoDB ObjectId when configured.');
}

export const env = {
  port,
  mongoUri,
  authTokenSecret,
  corsOrigins,
  upiMerchantVpa,
  upiMerchantName,
  merchantApiKey,
  merchantUserId,
  websiteOrderAutoConfirmMatches,
};

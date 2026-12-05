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
);
const apkManagementPassword = process.env.APK_MANAGEMENT_PASSWORD ?? '';
const publicApiUrl = (process.env.PUBLIC_API_URL?.trim() || 'https://my-own-payment-gateway.onrender.com')
  .replace(/\/+$/, '');
const smtpHost = process.env.SMTP_HOST?.trim() ?? '';
const smtpUser = process.env.SMTP_USER?.trim() ?? '';
const smtpPassword = process.env.SMTP_PASSWORD ?? '';
const emailFrom = process.env.EMAIL_FROM?.trim() ?? '';
const smtpPort = Number(process.env.SMTP_PORT ?? 587);
const smtpSecureValue = process.env.SMTP_SECURE?.trim().toLowerCase() ?? 'false';
const smtpConfigured = Boolean(smtpHost || smtpUser || smtpPassword || emailFrom);

if (smtpConfigured && (!smtpHost || !smtpUser || !smtpPassword || !emailFrom)) {
  throw new Error('Configure SMTP_HOST, SMTP_USER, SMTP_PASSWORD, and EMAIL_FROM together.');
}
if (!Number.isInteger(smtpPort) || smtpPort < 1 || smtpPort > 65535) {
  throw new Error('SMTP_PORT must be an integer between 1 and 65535.');
}
if (!['true', 'false'].includes(smtpSecureValue)) {
  throw new Error('SMTP_SECURE must be true or false.');
}

if (merchantApiKey && Buffer.byteLength(merchantApiKey, 'utf8') < 32) {
  throw new Error('MERCHANT_API_KEY must contain at least 32 characters when configured.');
}
if (apkManagementPassword && Buffer.byteLength(apkManagementPassword, 'utf8') > 128) {
  throw new Error('APK_MANAGEMENT_PASSWORD must be at most 128 bytes when configured.');
}
if (merchantUserId && !/^[a-f\d]{24}$/i.test(merchantUserId)) {
  throw new Error('MERCHANT_USER_ID must be a valid MongoDB ObjectId when configured.');
}
const parsedPublicApiUrl = new URL(publicApiUrl);
if (
  parsedPublicApiUrl.protocol !== 'https:' &&
  !(parsedPublicApiUrl.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(parsedPublicApiUrl.hostname))
) {
  throw new Error('PUBLIC_API_URL must use HTTPS (HTTP is allowed only for localhost).');
}
if (
  parsedPublicApiUrl.pathname !== '/' ||
  parsedPublicApiUrl.search ||
  parsedPublicApiUrl.hash ||
  parsedPublicApiUrl.username ||
  parsedPublicApiUrl.password
) {
  throw new Error('PUBLIC_API_URL must be an origin without a path, query, credentials, or fragment.');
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
  apkManagementPassword,
  publicApiUrl,
  emailSmtp: smtpConfigured
    ? {
        host: smtpHost,
        port: smtpPort,
        secure: smtpSecureValue === 'true',
        user: smtpUser,
        password: smtpPassword,
        from: emailFrom,
      }
    : null,
};

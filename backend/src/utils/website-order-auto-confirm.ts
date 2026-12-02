export function parseWebsiteOrderAutoConfirmMatches(
  value: string | undefined,
  nodeEnv: string | undefined,
) {
  const normalized = value?.trim().toLowerCase() ?? 'false';
  if (normalized !== 'true' && normalized !== 'false') {
    throw new Error('WEBSITE_ORDER_AUTO_CONFIRM_MATCHES must be true or false.');
  }
  if (normalized === 'true' && nodeEnv === 'production') {
    throw new Error('WEBSITE_ORDER_AUTO_CONFIRM_MATCHES is test-only and cannot be enabled in production.');
  }
  return normalized === 'true';
}

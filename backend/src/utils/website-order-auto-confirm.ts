export function parseWebsiteOrderAutoConfirmMatches(
  value: string | undefined,
) {
  const normalized = value?.trim().toLowerCase() ?? 'false';
  if (normalized !== 'true' && normalized !== 'false') {
    throw new Error('WEBSITE_ORDER_AUTO_CONFIRM_MATCHES must be true or false.');
  }
  return normalized === 'true';
}

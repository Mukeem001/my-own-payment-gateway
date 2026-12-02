export function canMerchantConfirmWebsiteOrder(
  order: { status: string; active: boolean; expiresAt: Date },
  now = new Date(),
) {
  return order.status === 'sms_candidate' && order.active && order.expiresAt > now;
}

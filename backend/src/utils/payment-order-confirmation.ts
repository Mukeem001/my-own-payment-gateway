export function canMerchantConfirmWebsiteOrder(
  order: { status: string; active: boolean; expiresAt: Date },
  now = new Date(),
  manualApprovalEnabled = true,
) {
  return manualApprovalEnabled && order.status === 'sms_candidate' && order.active && order.expiresAt > now;
}

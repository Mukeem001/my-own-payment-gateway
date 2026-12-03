export const SUPPORTED_NOTIFICATION_APP_PACKAGES = new Set([
  'com.phonepe.app',
  'com.phonepe.app.business',
  'net.one97.paytm',
  'com.paytm.business',
  'com.google.android.apps.nbu.paisa.user',
  'com.google.android.apps.nbu.paisa.merchant',
  'com.bharatpe.app',
  'in.amazon.mShop.android.shopping',
  'com.amazon.sellermobile.android',
  'com.mobikwik_new',
  'com.mobikwik.business',
  'com.apbl.merchant',
  'com.fampay.in',
  'com.nextbillion.groww',
  'com.tatadigital.tcp',
  'money.jupiter',
  'indwin.c3.shareapp',
]);

export function filterSupportedNotificationApps(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return [...new Set(value.filter(
    (packageName): packageName is string =>
      typeof packageName === 'string' &&
      SUPPORTED_NOTIFICATION_APP_PACKAGES.has(packageName),
  ))];
}

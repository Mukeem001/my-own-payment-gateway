import assert from 'node:assert/strict';
import test from 'node:test';
import { filterSupportedNotificationApps } from './supported-notification-apps';

test('filters unsupported app packages and removes duplicates from saved selections', () => {
  assert.deepEqual(
    filterSupportedNotificationApps([
      'com.phonepe.app',
      'com.phonepe.app.business',
      'net.one97.paytm',
      'com.google.android.apps.nbu.paisa.user',
      'com.mobikwik_new',
      'com.example.unrelated',
      'com.phonepe.app.business',
      null,
    ]),
    [
      'com.phonepe.app',
      'com.phonepe.app.business',
      'net.one97.paytm',
      'com.google.android.apps.nbu.paisa.user',
      'com.mobikwik_new',
    ],
  );
});

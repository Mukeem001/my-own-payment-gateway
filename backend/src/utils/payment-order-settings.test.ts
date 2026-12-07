import assert from 'node:assert/strict';
import test from 'node:test';
import { env } from '../config/env';
import { createUpiQr, isMerchantPaymentConfigured, resolvePaymentOrderSettings } from '../services/payment-order.service';

test('saved account settings override environment defaults, including false toggles', () => {
  const settings = resolvePaymentOrderSettings({
    upiMerchantVpa: 'store@upi',
    upiMerchantName: 'Store',
    websiteOrderAutoApproval: false,
    websiteOrderManualApproval: false,
  });

  assert.deepEqual(settings, {
    upiMerchantVpa: 'store@upi',
    upiMerchantName: 'Store',
    websiteOrderAutoApproval: false,
    websiteOrderManualApproval: false,
  });
});

test('unsaved account settings inherit the backend environment defaults', () => {
  assert.deepEqual(resolvePaymentOrderSettings(undefined), {
    upiMerchantVpa: env.upiMerchantVpa,
    upiMerchantName: env.upiMerchantName,
    websiteOrderAutoApproval: env.websiteOrderAutoConfirmMatches,
    websiteOrderManualApproval: true,
  });
});

test('new UPI QR uses the account merchant VPA and display name', async () => {
  const settings = {
    upiMerchantVpa: 'store@upi',
    upiMerchantName: 'Store name',
  };
  const qr = await createUpiQr(12_345, 'PG123', settings);
  const params = new URL(qr.upiUri).searchParams;

  assert.equal(params.get('pa'), settings.upiMerchantVpa);
  assert.equal(params.get('pn'), settings.upiMerchantName);
  assert.equal(params.get('am'), '123.45');
  assert.equal(params.get('tn'), 'Payment PG123');
  assert.equal(params.has('tr'), false);
  assert.match(qr.upiUri, /pn=Store%20name/);
});

test('only valid merchant VPA and a non-empty display name are accepted', () => {
  assert.equal(isMerchantPaymentConfigured({
    upiMerchantVpa: 'store@upi',
    upiMerchantName: 'Store',
  }), true);
  assert.equal(isMerchantPaymentConfigured({
    upiMerchantVpa: 'invalid-vpa',
    upiMerchantName: 'Store',
  }), false);
  assert.equal(isMerchantPaymentConfigured({
    upiMerchantVpa: 'store@upi',
    upiMerchantName: ' ',
  }), false);
});

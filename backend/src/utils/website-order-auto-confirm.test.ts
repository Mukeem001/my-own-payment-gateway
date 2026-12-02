import assert from 'node:assert/strict';
import test from 'node:test';
import { parseWebsiteOrderAutoConfirmMatches } from './website-order-auto-confirm';

test('auto-confirm is disabled by default and can be explicitly enabled outside production', () => {
  assert.equal(parseWebsiteOrderAutoConfirmMatches(undefined, 'development'), false);
  assert.equal(parseWebsiteOrderAutoConfirmMatches(' TRUE ', 'development'), true);
  assert.equal(parseWebsiteOrderAutoConfirmMatches('false', 'production'), false);
});

test('rejects invalid values and blocks enabling auto-confirm in production', () => {
  assert.throws(
    () => parseWebsiteOrderAutoConfirmMatches('yes', 'development'),
    /must be true or false/,
  );
  assert.throws(
    () => parseWebsiteOrderAutoConfirmMatches('true', 'production'),
    /cannot be enabled in production/,
  );
});

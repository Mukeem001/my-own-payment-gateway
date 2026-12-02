import assert from 'node:assert/strict';
import test from 'node:test';
import { parseWebsiteOrderAutoConfirmMatches } from './website-order-auto-confirm';

test('auto-confirm is disabled by default and can be explicitly enabled', () => {
  assert.equal(parseWebsiteOrderAutoConfirmMatches(undefined), false);
  assert.equal(parseWebsiteOrderAutoConfirmMatches(' TRUE '), true);
  assert.equal(parseWebsiteOrderAutoConfirmMatches('false'), false);
});

test('rejects invalid values but allows explicit production opt-in for controlled tests', () => {
  assert.throws(
    () => parseWebsiteOrderAutoConfirmMatches('yes'),
    /must be true or false/,
  );
  assert.equal(parseWebsiteOrderAutoConfirmMatches('true'), true);
});

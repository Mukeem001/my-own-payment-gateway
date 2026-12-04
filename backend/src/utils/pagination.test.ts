import assert from 'node:assert/strict';
import test from 'node:test';
import { DEFAULT_PAGE_SIZE, MAX_PAGE_SIZE, parsePaginationParams } from './pagination';

test('pagination stays opt-in for existing clients', () => {
  assert.deepEqual(parsePaginationParams(undefined, undefined), { requested: false });
});

test('parses bounded page parameters and supplies omitted defaults', () => {
  assert.deepEqual(parsePaginationParams('25', '30'), {
    requested: true,
    limit: 25,
    offset: 30,
  });
  assert.deepEqual(parsePaginationParams(undefined, '0'), {
    requested: true,
    limit: DEFAULT_PAGE_SIZE,
    offset: 0,
  });
  assert.deepEqual(parsePaginationParams(String(MAX_PAGE_SIZE), undefined), {
    requested: true,
    limit: MAX_PAGE_SIZE,
    offset: 0,
  });
});

test('rejects malformed or out-of-range pagination parameters', () => {
  for (const [limit, offset] of [
    ['0', undefined],
    [String(MAX_PAGE_SIZE + 1), undefined],
    ['1.5', undefined],
    [['10'], undefined],
    [undefined, '-1'],
    [undefined, '100001'],
    [undefined, 'not-a-number'],
  ]) {
    assert.ok('error' in parsePaginationParams(limit, offset));
  }
});

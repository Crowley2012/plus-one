import test from 'node:test';
import assert from 'node:assert/strict';
import { readPage, stamped } from '../stamp.js';

test('file versions in index.html are current (if not, run `npm run stamp`)', () => {
  const page = readPage();
  assert.ok(page === stamped(page), 'index.html is out of date: run `npm run stamp`');
});

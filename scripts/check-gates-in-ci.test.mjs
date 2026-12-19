import { test } from 'node:test';
import assert from 'node:assert/strict';
import { findGatesMissingInCi } from './check-gates-in-ci.mjs';

const GATES =
  'node scripts/check-a.mjs && node scripts/check-b.mjs && node --test scripts/*.test.mjs';

test('гейт без шага в CI назван', () => {
  const ci = 'run: node scripts/check-a.mjs';
  assert.deepEqual(findGatesMissingInCi(GATES, [ci]), ['check-b.mjs']);
});

test('все гейты в CI — пусто; лишние шаги CI не мешают', () => {
  const ci =
    'run: node scripts/check-a.mjs\nrun: node scripts/check-b.mjs --summary=x\nrun: node scripts/check-c.mjs';
  assert.deepEqual(findGatesMissingInCi(GATES, [ci]), []);
});

test('гейт, упомянутый дважды, называется один раз', () => {
  const gates = 'node scripts/check-b.mjs && node scripts/check-b.mjs --update';
  assert.deepEqual(findGatesMissingInCi(gates, ['']), ['check-b.mjs']);
});

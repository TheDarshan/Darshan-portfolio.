import test from 'node:test';
import assert from 'node:assert/strict';
import {
  COVERED_SCALE,
  formatCounter,
  getActiveCardIndex,
  getCoverRange,
  getEnterRange,
} from './stackMath';

test('getEnterRange orders card transitions sequentially without overlap', () => {
  const total = 4;
  assert.deepEqual(getEnterRange(0, total), { start: 0, end: 0 });
  const r1 = getEnterRange(1, total);
  const r2 = getEnterRange(2, total);
  const r3 = getEnterRange(3, total);

  assert.ok(r1.start > 0 && r1.end > r1.start);
  assert.ok(r2.start > r1.end && r2.end > r2.start);
  assert.ok(r3.start > r2.end && r3.end < 1);
});

test('getCoverRange mirrors the entering range of the following card', () => {
  const total = 4;
  assert.deepEqual(getCoverRange(0, total), getEnterRange(1, total));
  assert.deepEqual(getCoverRange(1, total), getEnterRange(2, total));
  assert.deepEqual(getCoverRange(2, total), getEnterRange(3, total));
  assert.deepEqual(getCoverRange(3, total), { start: 1, end: 1 });
  assert.equal(COVERED_SCALE, 0.92);
});

test('getActiveCardIndex tracks scroll progress forward and backward', () => {
  const total = 4;
  assert.equal(getActiveCardIndex(0, total), 0);
  assert.equal(getActiveCardIndex(0.25, total), 1);
  assert.equal(getActiveCardIndex(0.55, total), 2);
  assert.equal(getActiveCardIndex(0.95, total), 3);
  assert.equal(getActiveCardIndex(1, total), 3);
  assert.equal(getActiveCardIndex(-0.2, total), 0);
  assert.equal(getActiveCardIndex(1.5, total), 3);
});

test('formatCounter outputs 1-based "current / total" labels', () => {
  assert.equal(formatCounter(0, 4), '1 / 4');
  assert.equal(formatCounter(1, 4), '2 / 4');
  assert.equal(formatCounter(3, 4), '4 / 4');
  assert.equal(formatCounter(9, 4), '4 / 4');
  assert.equal(formatCounter(-1, 4), '1 / 4');
});

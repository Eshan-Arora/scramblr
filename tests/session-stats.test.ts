import assert from 'node:assert/strict';
import test from 'node:test';
import { rollingAverages, solveScore } from '../src/lib/session-stats.ts';

test('scores include penalties at displayed precision', () => {
  assert.equal(solveScore({ timeMs: 10129, penalty: '+2' }), 1212);
  assert.equal(solveScore({ timeMs: 10129, penalty: 'DNF' }), Infinity);
});

test('rolling averages include only complete windows and trim DNFs as slowest', () => {
  assert.deepEqual(rollingAverages([1, 2, 3, 4]), []);
  assert.deepEqual(rollingAverages([Infinity, Infinity, 900, 900, 1100, 1000, 800]), [
    { size: 5, current: Infinity, best: 933 }
  ]);
});

test('larger averages trim five percent from each end and track earlier bests', () => {
  const scores = Array.from({ length: 1040 }, (_, i) => (137 * i) % 521);
  for (const { size, current, best } of rollingAverages(scores)) {
    const trim = Math.ceil(size / 20);
    const windows = scores.slice(size - 1).map((_, start) => {
      const middle = scores.slice(start, start + size).sort((a, b) => a - b).slice(trim, -trim);
      return Math.round(middle.reduce((sum, n) => sum + n, 0) / middle.length);
    });
    assert.equal(current, windows[0]);
    assert.equal(best, Math.min(...windows));
  }
  assert.deepEqual(rollingAverages(scores).map(column => column.size), [5, 12, 100, 1000]);
});

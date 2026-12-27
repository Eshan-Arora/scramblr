import { test } from 'node:test';
import assert from 'node:assert/strict';
import { review, ReviewQueue } from '../src/lib/review.ts';
import { emptyPair, nextPair } from '../src/lib/letter-pairs.ts';
import { nextComm, plan } from '../src/lib/three-style.ts';
import { emptyComm } from '../src/lib/comm-card.ts';

const day = 86_400_000;

test('early credit scales the next interval without letting repeated Good skip levels', () => {
  const week = { level: 4, due: 7 * day };
  assert.deepEqual(review(week, true, 5 * day), week);
  const early = review(week, true, 6 * day);
  assert.deepEqual(early, { level: 5, due: 18 * day });
  assert.deepEqual(review(early, true, 6 * day + 1000), early);
  assert.deepEqual(review(week, true, 7 * day), { level: 5, due: 21 * day });
  assert.deepEqual(review(week, false, day, 53000), { level: 0, due: day + 53000 });
  assert.deepEqual(review({ level: 7, due: day }, true, day), { level: 7, due: 61 * day });
  const tenMinutes = review(emptyPair, true, 0);
  assert.deepEqual(tenMinutes, { level: 1, due: 600000 });
  assert.deepEqual(review(tenMinutes, true, 449999), tenMinutes);
  assert.deepEqual(review(tenMinutes, true, 450000), { level: 2, due: 450000 + 0.75 * day });
});

test('weights favor weaker and more overdue cards, with due retries ahead of both', () => {
  const cards = new Map([
    ['strong', { level: 6, due: 3 * day }],
    ['weak', { level: 2, due: 3 * day }],
    ['late', { level: 2, due: day }],
    ['due', { level: 2, due: 2 * day }],
    ['miss', { level: 0, due: 2 * day }],
  ]);
  const keys = ['strong', 'weak', 'due', 'late', 'miss', 'new'];
  const queue = new ReviewQueue(() => 0.5);
  const order = () => queue.order(keys, cards, '', 2 * day);
  assert.deepEqual(order(), ['miss', 'late', 'due', 'new', 'weak', 'strong']);
  queue.record('weak');
  assert.deepEqual(order().slice(-2), ['strong', 'weak']);
  cards.set('weak', { level: 0, due: day });
  assert.equal(order()[0], 'weak');
});

test('a pending retry allows fresh passes and interrupts one when ready', () => {
  const queue = new ReviewQueue(() => 0.5);
  const cards = new Map([
    ['miss', { level: 0, due: 60000 }],
    ['weak', { level: 1, due: day }],
    ['strong', { level: 6, due: day }],
  ]);
  const order = (now: number) => queue.order([...cards.keys()], cards, '', now);
  queue.record('weak');
  queue.record('strong');
  assert.deepEqual(order(1000), ['weak', 'strong', 'miss']);
  queue.record('weak');
  assert.deepEqual(order(2000), ['strong', 'weak', 'miss']);
  assert.deepEqual(order(60000), ['miss', 'strong', 'weak']);
});

for (const mode of ['letter pairs', '3-style']) {
  test(mode + ' reshuffles timestamp-ordered reviews and covers each pair in extra passes', () => {
    let seed = 42;
    const queue = new ReviewQueue(() => (seed = seed * 16807 % 2147483647) / 2147483647);
    const keys = plan.slice(0, 150);
    const stages = [{ name:'Practice', pairs:keys }];
    const cards = new Map(keys.map((key, due) => [key, { ...emptyPair, ...emptyComm, level:2, due:due + 1 }]));
    let previous = '';
    function pass() {
      return keys.map(() => {
        const key = mode === '3-style' ? nextComm(stages, cards, previous, day, queue)
          : nextPair(cards, previous, day, queue);
        assert.notEqual(key, previous);
        const card = cards.get(key)!;
        cards.set(key, { ...card, ...review(card, true, day) });
        queue.record(key);
        previous = key;
        return key;
      });
    }
    let last = keys;
    for (let i = 0; i < 3; i++) {
      const next = pass();
      assert.deepEqual(new Set(next), new Set(keys));
      assert.ok(next.filter((key, index) => key === last[index]).length < 10);
      last = next;
    }
  });
}

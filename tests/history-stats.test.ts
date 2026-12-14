import assert from 'node:assert/strict';
import test from 'node:test';
import 'fake-indexeddb/auto';
import { change, db, entry, readHistory, write } from '../src/lib/storage.ts';
import { maxWindow, snapshot } from '../src/lib/session-stats.ts';
import { scanHistory } from '../src/lib/history-stats.ts';

const solve = (at: number, score: number) => ({
  id: String(at), sessionId: 'test', at, timeMs: (score === Infinity ? 4000 : score) * 10,
  eventId: '333', scramble: 'R', penalty: score === Infinity ? 'DNF' as const : undefined,
});

test('a complete history determines every best even when the previous page had the same count and revision', () => {
  const page = (scores: number[]) => ({
    session: 'test', total: scores.length, solves: scores.map((score, i) => solve(scores.length - i, score)),
  });
  const before = snapshot(page([896, 1229, 906, 888, 1191]));
  const corrected = page([896, 1229, 906, Infinity, 1191]);
  const after = snapshot(corrected, before);
  assert.equal(after.bests?.single.timeMs, 8960);
  assert.equal(after.bests?.averages.get(5), 1109);
  assert.deepEqual(after, snapshot(corrected));
});

test('the solve, current ao5 and new best change together when the second DNF drops out', () => {
  const solves = [2897, Infinity, 3418, 3396, Infinity, ...Array(407).fill(3387)]
    .map((score, i) => solve(412 - i, score));
  const before = snapshot({ session: 'test', total: 412, solves });
  assert.equal(before.averages[0].current, Infinity);
  assert.equal(before.bests?.averages.get(5), 3387);
  const page = { session: 'test', total: 413, solves: [solve(413, 2640), ...solves] };
  const after = snapshot(page, before);
  assert.equal(after.averages[0].current, 3237);
  assert.equal(after.bests?.averages.get(5), 3237);
  assert.deepEqual(after.bests, snapshot(page).bests);
  assert.equal(snapshot({ ...page, session: 'empty', total: 0, solves: [] }, after).bests, undefined);
});

test('large sessions keep current windows during scans and reuse bests only for appends', async t => {
  globalThis.window = new EventTarget() as Window & typeof globalThis;
  t.after(() => db.close());
  const owner = 'guest';
  const session = 'test';
  const read = () => readHistory(owner, session, maxWindow);
  const rows = Array.from({ length: 2050 }, (_, i) => {
    const s = solve(2 * i, i < 5 ? 2000 : 3500);
    return entry(owner, 'solve', s.id, s);
  });
  await db.records.bulkPut(rows);
  const initial = snapshot(await read());
  assert.equal(initial.bests, undefined);
  assert.deepEqual(initial.averages.map(a => a.current), [3500, 3500, 3500, 3500]);
  const loaded = { ...initial, bests: await scanHistory(owner, session) };
  assert.equal(loaded.bests.averages.get(5), 2000);
  await write(owner, change('solve', '4100', 'create', solve(4100, 1800)));
  const appended = snapshot(await read(), loaded);
  assert.equal(appended.bests?.single.timeMs, 18000);
  assert.deepEqual(appended.bests, await scanHistory(owner, session));
  await write(owner, change('solve', '0', 'edit', { penalty: 'DNF' }));
  const edited = snapshot(await read(), appended);
  assert.equal(edited.bests, undefined);
  assert.equal(edited.averages[0].current, 3500);
  const rescanned = { ...edited, bests: await scanHistory(owner, session) };
  await write(owner, change('solve', '1', 'create', solve(1, 1000)));
  assert.equal(snapshot(await read(), rescanned).bests, undefined);
  await write(owner, change('solve', '4100', 'delete'));
  const removed = snapshot(await read(), rescanned);
  assert.equal(removed.bests, undefined);
  assert.equal(removed.solves[0].id, '4098');
});

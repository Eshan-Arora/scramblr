import assert from 'node:assert/strict';
import { test } from 'node:test';
import 'fake-indexeddb/auto';
import { events } from '../src/lib/events.ts';
import { cachedEvents, saveScramble } from '../src/lib/scramble-cache.ts';
import { prepareScramble, startScrambleCache } from '../src/scrambles.ts';

test('the queue serves selections first, fills missing events once, and releases the worker', { timeout: 5000 }, async t => {
  const started = Promise.withResolvers<void>();
  const resume = Promise.withResolvers<void>();
  let idle = Promise.withResolvers<void>();
  const jobs: string[] = [];
  let active = 0;
  let peak = 0;
  class Solver {
    onmessage!: (message: { data: { text: string } }) => void;
    async postMessage({ event }: { event: string }) {
      peak = Math.max(peak, ++active);
      jobs.push(event);
      if (jobs.length === 1) {
        started.resolve();
        await resume.promise;
      }
      active--;
      this.onmessage({ data: { text: event + '-' + jobs.length } });
    }
    terminate() { idle.resolve(); }
  }
  Object.defineProperty(globalThis, 'Worker', { value: Solver, configurable: true });
  t.after(() => Reflect.deleteProperty(globalThis, 'Worker'));

  // A spare from the previous cache format should remain usable.
  await saveScramble('222\u00001', 'legacy');
  const stop = startScrambleCache();
  t.after(stop);
  await started.promise;
  const selected = prepareScramble('fto');
  // A cache hit completes even while the background job is blocked.
  assert.deepEqual(await prepareScramble('222'), { text: 'legacy' });
  resume.resolve();
  assert.deepEqual(await selected, { text: 'fto-2' });
  await idle.promise;
  assert.equal(peak, 1);
  assert.deepEqual(await cachedEvents(), events.map(event => event.id).sort());

  const filled = jobs.length;
  idle = Promise.withResolvers<void>();
  const [first, second] = await Promise.all([prepareScramble('444'), prepareScramble('444')]);
  assert.ok(first.text && second.text);
  assert.notEqual(first.text, second.text);
  await idle.promise;
  assert.deepEqual(jobs.slice(filled), ['444', '444']);
  assert.deepEqual(await cachedEvents(), events.map(event => event.id).sort());
});

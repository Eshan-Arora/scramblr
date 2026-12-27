import { test } from 'node:test';
import assert from 'node:assert/strict';
import 'fake-indexeddb/auto';
import { cornerGrid, emptyPair, nextPair, validPairChange } from '../src/lib/letter-pairs.ts';
import { review } from '../src/lib/review.ts';
import { defaults } from '../src/lib/settings.ts';
import { speffzScheme } from '../src/lib/letter-scheme.ts';
import { db, change, write, imageKeys, claim, applyPage } from '../src/lib/storage.ts';
import { saveImage, readImage } from '../src/lib/pair-images.ts';

test('corner grid follows the current scheme and whole buffer piece', () => {
  const grid = cornerGrid(defaults, true);
  assert.equal(grid.pairs.size, 378);
  assert.equal(grid.letters.length, 21);
  for (const letter of 'CJM') assert.ok(!grid.letters.includes(letter));
  assert.ok(grid.pairs.has('AB') && grid.pairs.has('BA'));
  assert.ok(!grid.pairs.has('AE') && !grid.pairs.has('RA'));
  assert.equal(cornerGrid(defaults, false).pairs.size, 576);
  const customScheme = speffzScheme();
  customScheme.corners[2] = 'Z';
  const custom = { ...defaults, letterScheme: 'custom' as const, customScheme };
  assert.ok(!cornerGrid(custom, true).letters.includes('Z'));
  assert.ok(cornerGrid({ ...custom, cornerBuffer: 'UBL' }, true).pairs.has('ZB'));
});

test('spaced reviews return due misses before new pairs and avoid immediate repeats', () => {
  const again = review({ level: 5, due: 0 }, false, 10);
  const good = review({ level: 0, due: 0 }, true, 10);
  assert.ok(again.due < good.due && good.due < review({ level: 1, due: 0 }, true, 10).due);
  const deck = new Map([
    ['AB', { ...emptyPair, ...good }],
    ['AC', { ...emptyPair, ...again }],
    ['AD', emptyPair],
  ]);
  assert.equal(nextPair(deck, '', 15), 'AD');
  assert.equal(nextPair(deck, '', again.due + 1), 'AC');
  assert.equal(nextPair(deck, 'AC', again.due + 1), 'AD');
  deck.delete('AD');
  assert.equal(nextPair(deck, '', 11), 'AB');
  deck.delete('AB');
  assert.equal(nextPair(deck, 'AC', 12), 'AC');
  deck.clear();
  assert.equal(nextPair(deck), '');
});

test('sync accepts only pair words and valid review metadata', () => {
  assert.ok(validPairChange('AB', 'create', emptyPair));
  assert.ok(validPairChange('AB', 'edit', review({ level: 0, due: 0 }, true)));
  assert.ok(!validPairChange('AB', 'create', review({ level: 1, due: 0 }, false)));
  assert.ok(!validPairChange('AB', 'edit', { ...emptyPair, image: 'x' }));
  assert.ok(!validPairChange('AB', 'edit', { ...emptyPair, level: -1 }));
  assert.ok(!validPairChange('ABC', 'create', emptyPair));
  assert.ok(!validPairChange('AB', 'create', { ...emptyPair, word: 'x'.repeat(101) }));
});

test('local images follow guest claim and never enter sync, reviews merge with remote words', async () => {
  globalThis.window = new EventTarget() as Window & typeof globalThis;
  const initial = { ...emptyPair, word: 'boat' };
  await write('guest', change('pair', 'AB', 'create', initial));
  await saveImage('guest', 'AB', new Blob(['test']));
  await claim('alice');
  assert.deepEqual(await imageKeys('guest'), []);
  assert.deepEqual(await imageKeys('alice'), ['AB']);
  assert.equal(await (await readImage('alice','AB'))?.text(), 'test');
  assert.equal(await readImage('bob','AB'), undefined);
  assert.deepEqual((await db.queue.toArray()).filter(row => row.kind === 'pair').map(row => row.payload), [initial]);
  await db.queue.clear();
  const progress = review({ level: 1, due: 0 }, true);
  await write('alice', change('pair','AB','edit',progress));
  await applyPage('alice', [{kind:'pair',entity:'AB',body:JSON.stringify({...initial,word:'sail'}),deleted:0}],
    '[1,"pair","AB"]', '[0,"",""]');
  assert.deepEqual((await db.records.get(['alice','pair','AB']))?.body, {word:'sail',...progress});
  await saveImage('alice', 'AB', null);
  assert.deepEqual(await imageKeys('alice'), []);
  db.close();
});

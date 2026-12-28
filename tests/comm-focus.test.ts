import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import 'fake-indexeddb/auto';
import { validFocusChange } from '../src/lib/comm-focus.ts';
import { lessonsFor, personalPlan } from '../src/lib/three-style.ts';
import { applyPage, claim, commFocus, db, saveCommFocus, setMeta } from '../src/lib/storage.ts';

const phone = ['Familiar setups', 'Eight-movers:DG'];
const laptop = ['First setups:DH'];

test('focus accepts whole milestones and individual drills, never arbitrary sync payloads', () => {
  for (const lesson of lessonsFor(personalPlan(new Map()).milestones)) {
    assert.ok(validFocusChange('three-style', 'create', { names: [lesson.name] }));
    assert.ok(validFocusChange('three-style', 'edit', { names: lesson.drills.map(d => d.name) }));
  }
  for (const names of [[], ['missing'], ['Advanced:ZZ'], [...phone, ...phone], 'Advanced', null]) {
    assert.ok(!validFocusChange('three-style', 'edit', { names }));
  }
  assert.ok(!validFocusChange('three-style', 'edit', { names: phone, level: 0 }));
  assert.ok(!validFocusChange('other', 'create', { names: phone }));
  assert.ok(!validFocusChange('three-style', 'delete', { names: phone }));
});

test('legacy selections stay local until confirmation and offline edits survive a download', async () => {
  Object.assign(globalThis, { window: new EventTarget() });
  await setMeta('alice.comm-focus', phone.join('|'));
  assert.deepEqual(await commFocus('alice'), phone);
  assert.deepEqual(await commFocus('bob'), []);
  assert.equal(await db.queue.count(), 0);
  const remote = { kind: 'focus' as const, entity: 'three-style', body: JSON.stringify({ names: laptop }), deleted: 0 };
  await applyPage('alice', [remote], '[1,"focus","three-style"]', '[0,"",""]');
  assert.deepEqual(await commFocus('alice'), laptop);
  await saveCommFocus('alice', phone);
  await applyPage('alice', [remote], '[2,"focus","three-style"]', '[1,"focus","three-style"]');
  assert.deepEqual(await commFocus('alice'), phone);
  assert.deepEqual((await db.queue.toArray()).map(c => c.action), ['edit']);
  await db.delete();
  await db.open();
});

test('confirmed choices replace each other in server order and guest adoption only initializes', async () => {
  Object.assign(globalThis, { window: new EventTarget() });
  const sql = new DatabaseSync(':memory:');
  sql.exec(readFileSync(new URL('../migrations/0002_sync.sql', import.meta.url), 'utf8'));
  const push = sql.prepare('INSERT OR IGNORE INTO receipts(owner,op,kind,entity,action,payload) VALUES (?,?,?,?,?,?)');
  const read = () => JSON.parse(String(sql.prepare("SELECT body FROM records WHERE owner='alice' AND kind='focus'").get()!.body)).names;
  // Independent local owners simulate two offline devices with no cached server row.
  await setMeta('phone.comm-focus', phone.join('|'));
  await saveCommFocus('phone', phone);
  await saveCommFocus('laptop', laptop);
  await saveCommFocus('guest', ['Advanced']);
  await claim('alice');
  assert.deepEqual(await commFocus('guest'), []);
  assert.deepEqual(await commFocus('alice'), ['Advanced']);
  const queue = await db.queue.toArray();
  function sync(device: string) {
    for (const c of queue.filter(c => c.owner === device && c.kind === 'focus')) {
      assert.ok(validFocusChange(c.entity, c.action, c.payload));
      push.run('alice', c.op, c.kind, c.entity, c.action, JSON.stringify(c.payload));
    }
  }
  sync('laptop');
  assert.deepEqual(read(), laptop);
  sync('phone');
  assert.deepEqual(read(), phone);
  sync('laptop'); // Replaying an acknowledged batch cannot overwrite a newer choice.
  sync('alice'); // An imported guest selection cannot replace an account selection.
  assert.deepEqual(read(), phone);
  sql.close();
  db.close();
});

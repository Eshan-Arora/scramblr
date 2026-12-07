import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import 'fake-indexeddb/auto';
import {
  db,
  change,
  claim,
  write,
  applyPage,
  migrate,
  preferences,
  solveCount,
  getMeta,
  byKind,
  history,
} from '../src/lib/storage.ts';

test('legacy migration retains IDs, the active session, event fallback and saved preferences across retries', async () => {
  const prefix = 'scramblr.sessions.v1.';
  const values: Record<string, string> = {
    [prefix + 'active']: 'old',
    [prefix + 'session.old']: JSON.stringify({ id: 'old', name: 'Classic', eventId: '444', used: 99 }),
    [prefix + 'solve.one']: JSON.stringify({
      id: 'one',
      sessionId: 'old',
      timeMs: 41000,
      at: 10,
      scramble: 'R',
      penalty: '+2',
    }),
    'scramblr.settings': JSON.stringify({ version: 1, top: 'yellow', front: 'blue', inspection: true }),
    unrelated: 'keep',
  };
  Object.defineProperties(values, {
    getItem: { value: (k: string) => values[k] ?? null },
    removeItem: { value: (k: string) => delete values[k] },
  });
  Object.defineProperty(globalThis, 'localStorage', { value: values, configurable: true });
  await migrate();
  await migrate();
  assert.deepEqual(Object.keys(values), ['unrelated']);
  assert.equal(await getMeta('guest.active'), 'old');
  assert.equal((await preferences('guest')).inspection, true);
  assert.equal(await solveCount('guest', 'old'), 1);
  const solve = await history('guest', 'old').first();
  assert.equal(solve?.body.eventId, '444');
  assert.equal(solve?.body.penalty, '+2');
  await db.delete();
  await db.open();
});

test('guest ownership moves once and a remote download preserves an offline penalty', async () => {
  globalThis.window = new EventTarget() as Window & typeof globalThis;
  const session = { id: 's', name: 'Practice', eventId: '333', position: 0, used: 1 };
  const solve = { id: 'a', sessionId: 's', at: 1, timeMs: 1000, scramble: 'R U', eventId: '333' };
  await write('guest', change('session', 's', 'create', session), change('solve', 'a', 'create', solve));
  await claim('alice');
  await claim('alice');
  assert.equal(await db.queue.count(), 3);
  assert.equal(await byKind('guest', 'solve').count(), 0);
  await db.queue.clear();
  await write('alice', change('solve', 'a', 'edit', { penalty: 'DNF' }));
  const page = [{ kind: 'solve' as const, entity: 'a', body: JSON.stringify(solve), deleted: 0 }];
  await applyPage('alice', page, '[4,"solve","a"]', '[0,"",""]');
  assert.equal((await history('alice', 's').first())?.body.penalty, 'DNF');
  await applyPage('alice', page, '[2,"solve","a"]', '[0,"",""]');
  assert.equal(await getMeta('alice.cursor'), '[4,"solve","a"]');
  assert.equal(await history('bob', 's').count(), 0);
  assert.equal(await solveCount('alice', 's'), 1);
  await write('alice', change('solve', 'a', 'delete'));
  assert.equal(await solveCount('alice', 's'), 0);
  db.close();
});

test('D1 deduplicates retries, keeps colliding sessions, and restores a deleted session only on a new solve', () => {
  const sql = new DatabaseSync(':memory:');
  sql.exec(readFileSync(new URL('../migrations/0002_sync.sql', import.meta.url), 'utf8'));
  const push = sql.prepare(
    'INSERT OR IGNORE INTO receipts(owner,op,kind,entity,action,payload) VALUES (?,?,?,?,?,?)',
  );
  const send = (op: string, kind: string, id: string, action: string, payload: object) =>
    push.run('alice', op, kind, id, action, JSON.stringify(payload));
  const row = (id: string) => sql.prepare('SELECT * FROM records WHERE entity=?').get(id)!;
  send('1', 'session', 's', 'create', { name: 'Practice' });
  send('2', 'session', 't', 'create', { name: 'Practice' });
  assert.equal(JSON.parse(String(row('t').body)).name, 'Practice (1)');
  send('3', 'solve', 'a', 'create', { sessionId: 's' });
  send('4', 'solve', 'a', 'edit', { penalty: '+2' });
  send('5', 'solve', 'a', 'edit', { penalty: 'DNF' });
  send('4', 'solve', 'a', 'edit', { penalty: '+2' });
  assert.equal(JSON.parse(String(row('a').body)).penalty, 'DNF');
  send('6', 'session', 's', 'delete', {});
  send('3', 'solve', 'a', 'create', { sessionId: 's' });
  send('7', 'solve', 'a', 'create', { sessionId: 's' });
  assert.equal(row('s').deleted, 1);
  send('8', 'solve', 'b', 'create', { sessionId: 's' });
  assert.equal(row('s').deleted, 0);
  assert.equal(row('s').revision, row('b').revision);
  sql.close();
});

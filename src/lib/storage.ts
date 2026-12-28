import type { Pair } from './letter-pairs.ts';
import type { CommCard } from './comm-card.ts';
import type { CommFocus } from './comm-focus.ts';
import Dexie, { type Table } from 'dexie';
import type { Session, Solve } from './sessions.svelte';
import { defaults, normalizeSettings, readSettings, type Settings } from './settings.ts';

export type Kind = 'session' | 'solve' | 'settings' | 'pair' | 'comm' | 'focus';
export type Body = Session | Solve | Settings | Pair | CommCard | CommFocus;
export type Change = {
  op: string;
  kind: Kind;
  entity: string;
  action: 'create' | 'edit' | 'delete';
  payload: Record<string, unknown>;
};
type Entry = {
  owner: string;
  kind: Kind;
  entity: string;
  body: Body;
  deleted: number;
  sessionId?: string;
  at?: number;
};
type Pending = Change & { owner: string; seq?: number };
export const guest = 'guest';
export const id = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');
class Storage extends Dexie {
  imageQueue!: Table<{ owner: string; pair: string; op: string; remove: boolean }, [string, string]>;
  images!: Table<{ owner: string; pair: string; blob: Blob; version?: string }, [string, string]>;
  records!: Table<Entry, [string, Kind, string]>;
  queue!: Table<Pending, number>;
  meta!: Table<{ key: string; value: string }, string>;
  constructor() {
    super('scramblr', { cache: 'disabled' });
    this.version(1).stores({
      records: '[owner+kind+entity],[owner+kind+deleted],[owner+sessionId+deleted+at+entity]',
      queue: '++seq,[owner+seq],[owner+kind+entity]',
      meta: 'key',
    });
    this.version(2).stores({ images: '[owner+pair]' });
    this.version(3).stores({ imageQueue: '[owner+pair]' }).upgrade(async tx => {
      for (const [owner, pair] of await tx.table('images').toCollection().primaryKeys()) {
        if (owner !== guest) await tx.table('imageQueue').put({ owner, pair, op: id(), remove: false });
      }
    });
  }
}
export const db = new Storage();
export async function imageKeys(owner: string) {
  const keys = await db.images.where('[owner+pair]').between([owner, ''], [owner, Dexie.maxKey]).primaryKeys();
  return keys.map(([, pair]) => pair);
}
export const getMeta = async (key: string) => (await db.meta.get(key))?.value;
export const setMeta = (key: string, value: string) => db.meta.put({ key, value });
export const byKind = (owner: string, kind: Kind) =>
  db.records.where('[owner+kind+deleted]').equals([owner, kind, 0]);
export function history(owner: string, session: string) {
  return db.records
    .where('[owner+sessionId+deleted+at+entity]')
    .between([owner, session, 0, -Infinity, ''], [owner, session, 0, Infinity, ''])
    .reverse();
}
const countKey = (owner: string, session: string) => owner + '.count.' + session;
const editKey = (owner: string, session: string) => owner + '.stats.' + session;
export async function solveCount(owner: string, session: string) {
  const cached = await getMeta(countKey(owner, session));
  return cached === undefined ? history(owner, session).count() : Number(cached);
}
export function readHistory(owner: string, session: string, limit: number) {
  return db.transaction('r', db.records, db.meta, async () => {
    const rows = await history(owner, session).limit(limit).toArray();
    const total = rows.length < limit ? rows.length : await solveCount(owner, session);
    const revision = await getMeta(editKey(owner, session));
    return { session, total, revision, solves: rows.map(row => row.body as Solve) };
  });
}
// Maintain counts in the same transaction as rows. Downloading a large
// session in pages must not rescan the whole growing session after each page.
async function putEntries(rows: Entry[], previous?: (Entry | undefined)[]) {
  if (!rows.length) return;
  const existing = previous ?? (await db.records.bulkGet(rows.map((r) => [r.owner, r.kind, r.entity])));
  const owner = rows[0].owner;
  const deltas = new Map<string, number>();
  const edited = new Set<string>();
  for (const [i, row] of rows.entries()) {
    if (row.kind !== 'solve') continue;
    const old = existing[i];
    if (old && !old.deleted) {
      // A sync echo leaves the previous windows intact. Edits and removals
      // can invalidate any best, even outside the loaded portion of history.
      if (!row.deleted && old.sessionId === row.sessionId && old.at === row.at &&
          (old.body as Solve).timeMs === (row.body as Solve).timeMs &&
          (old.body as Solve).penalty === (row.body as Solve).penalty) continue;
      edited.add(old.sessionId!);
      deltas.set(old.sessionId!, (deltas.get(old.sessionId!) ?? 0) - 1);
    }
    if (!row.deleted) deltas.set(row.sessionId!, (deltas.get(row.sessionId!) ?? 0) + 1);
  }
  for (const [session, delta] of deltas) {
    if (edited.has(session)) await setMeta(editKey(owner, session), id());
    if (delta) await setMeta(countKey(owner, session), String((await solveCount(owner, session)) + delta));
  }
  await db.records.bulkPut(rows);
}
export function entry(owner: string, kind: Kind, entity: string, body: Body, deleted = 0): Entry {
  const solve = kind === 'solve' ? (body as Solve) : undefined;
  return { owner, kind, entity, body, deleted, sessionId: solve?.sessionId, at: solve?.at };
}
export function change(kind: Kind, entity: string, action: Change['action'], payload: object = {}): Change {
  return { kind, entity, action, payload: JSON.parse(JSON.stringify(payload)), op: id() };
}
async function apply(owner: string, c: Change) {
  const existing = await db.records.get([owner, c.kind, c.entity]);
  if (c.action === 'create' && existing) return false;
  if ((!existing || existing.deleted) && c.action !== 'create') return false;
  const body = { ...existing?.body, ...c.payload } as Body;
  await putEntries([entry(owner, c.kind, c.entity, body, Number(c.action === 'delete'))], [existing]);
  return true;
}
export async function write(owner: string, ...changes: Change[]) {
  await db.transaction('rw', db.records, db.queue, db.meta, async () => {
    // A guest write from a tab still showing the old view can arrive just
    // after the adoption transaction. Keep it with the newly claimed history.
    if (owner === guest) owner = (await getMeta('identity')) ?? guest;
    for (const c of changes) {
      if (!(await apply(owner, c))) continue;
      if (owner !== guest) await db.queue.add({ ...c, owner });
      if (c.kind === 'solve' && c.action === 'create') {
        await setMeta(owner + '.used.' + c.payload.sessionId, String(c.payload.at));
        if (owner === guest) await setMeta('guest-solve', '1');
      }
    }
  });
  window.dispatchEvent(new Event('scramblr-write'));
}
export async function migrate() {
  const migrated = new Map<string, string>();
  await db.transaction('rw', db.records, db.meta, async () => {
    if (await getMeta('migrated')) return;
    const prefix = 'scramblr.sessions.v1.';
    for (const key of Object.keys(localStorage)) {
      if (key.startsWith(prefix) || key === 'scramblr.settings')
        migrated.set(key, localStorage.getItem(key)!);
    }
    const sessions: Session[] = [];
    for (const [key, value] of migrated) {
      if (key.startsWith(prefix + 'session.')) sessions.push(JSON.parse(value));
    }
    const names = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });
    sessions.sort(
      (a, b) =>
        (a.position ?? Infinity) - (b.position ?? Infinity) ||
        b.used - a.used ||
        names.compare(a.name, b.name) ||
        a.id.localeCompare(b.id),
    );
    for (const [position, s] of sessions.entries())
      await db.records.put(entry(guest, 'session', s.id, { ...s, position }));
    for (const [key, value] of migrated) {
      if (!key.startsWith(prefix + 'solve.')) continue;
      const solve = JSON.parse(value) as Solve;
      solve.eventId ??= sessions.find((s) => s.id === solve.sessionId)?.eventId ?? '333';
      await db.records.put(entry(guest, 'solve', solve.id, solve));
    }
    await db.records.put(entry(guest, 'settings', 'preferences', readSettings()));
    await setMeta(guest + '.active', localStorage.getItem(prefix + 'active') ?? '');
    await setMeta('migrated', '1');
  });
  // Once the IndexedDB transaction commits, obsolete guest copies can no
  // longer be mistaken for new data after signing out or changing accounts.
  for (const [key, oldValue] of migrated) {
    if (localStorage.getItem(key) === oldValue) localStorage.removeItem(key);
  }
}
// Guest ownership moves atomically. The server assigns conflicting session names
// and ignores preference initialization if the account already has settings.
export async function claim(owner: string, email = '', sessionId = '', expectedSignOut?: string) {
  return db.transaction('rw', [db.records, db.meta, db.queue, db.images, db.imageQueue], async () => {
    if ((await getMeta('last-sign-out')) !== expectedSignOut) return false;
    const sessions = new Set((await byKind(guest, 'session').primaryKeys()).map((key) => key[2]));
    for (const pair of await imageKeys(guest)) {
      const image = await db.images.get([guest, pair]);
      if (image && !(await db.images.get([owner, pair])) && !(await db.imageQueue.get([owner, pair]))) {
        await db.images.put({ ...image, owner });
        await db.imageQueue.put({ owner, pair, op: id(), remove: false });
      }
      await db.images.delete([guest, pair]);
    }
    for (const kind of ['settings', 'session', 'solve', 'pair', 'comm', 'focus'] as const) {
      for (;;) {
        const rows = await byKind(guest, kind).limit(512).toArray();
        if (!rows.length) break;
        const kept = [];
        for (const row of rows) {
          if (kind === 'solve' && !sessions.has(row.sessionId!)) continue;
          if (
            kind === 'session' &&
            (row.body as Session).name === 'Session 1' &&
            !(await history(guest, row.entity).first())
          )
            continue;
          kept.push(row);
        }
        // Already-owned IDs keep their local edits. The create operation is
        // independently idempotent at D1, including across import retries.
        const existing = await db.records.bulkGet(kept.map((r) => [owner, kind, r.entity]));
        const added = kept.filter((_, i) => !existing[i]).map((r) => ({ ...r, owner }));
        await putEntries(
          added,
          added.map(() => undefined),
        );
        await db.queue.bulkAdd(kept.map((r) => ({ ...change(kind, r.entity, 'create', r.body), owner })));
        await db.records.bulkDelete(rows.map((r) => [guest, kind, r.entity]));
      }
    }
    if (!(await db.records.get([owner, 'settings', 'preferences']))) {
      const initial = change('settings', 'preferences', 'create', defaults);
      await apply(owner, initial);
      await db.queue.add({ ...initial, owner });
    }
    const active = await getMeta(guest + '.active');
    if (active && sessions.has(active) && !(await getMeta(owner + '.active')))
      await setMeta(owner + '.active', active);
    for (const session of sessions) await db.meta.delete(countKey(guest, session));
    await setMeta('email', email);
    await setMeta('session-id', sessionId);
    await setMeta('guest-solve', '');
    await setMeta('identity', owner);
    return true;
  });
}
export async function applyPage(
  owner: string,
  rows: { kind: Kind; entity: string; body: string; deleted: number }[],
  cursor: string,
  expected: string,
) {
  await db.transaction('rw', db.records, db.meta, db.queue, async () => {
    if (((await getMeta(owner + '.cursor')) ?? '[0,"",""]') !== expected) return;
    await putEntries(rows.map((r) => entry(owner, r.kind, r.entity, JSON.parse(r.body), r.deleted)));
    const pending = await db.queue
      .where('[owner+kind+entity]')
      .anyOf(rows.map((r) => [owner, r.kind, r.entity]))
      .sortBy('seq');
    for (const c of pending) await apply(owner, c);
    await setMeta(owner + '.cursor', cursor);
  });
}
export async function preferences(owner: string) {
  return normalizeSettings(
    ((await db.records.get([owner, 'settings', 'preferences']))?.body as Settings) ?? null,
  );
}

export async function commFocus(owner: string): Promise<string[]> {
  const saved = await db.records.get([owner, 'focus', 'three-style']);
  // Old device-only selections stay local until someone confirms a choice.
  if (saved) return (saved.body as CommFocus).names;
  return (await getMeta(owner + '.comm-focus'))?.split('|') ?? [];
}

export function saveCommFocus(owner: string, names: string[]) {
  // A first edit on an offline device may race an existing account record.
  // Create if absent, then replace the selection as one explicit choice.
  return write(owner, change('focus', 'three-style', 'create', { names }),
    change('focus', 'three-style', 'edit', { names }));
}

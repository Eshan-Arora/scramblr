import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import 'fake-indexeddb/auto';
import { db, getMeta } from '../src/lib/storage.ts';
import { ImageQuotaError, prioritizeImages, readImage, saveImage, syncImages } from '../src/lib/pair-images.ts';

function database() {
  const sql = new DatabaseSync(':memory:');
  sql.exec(readFileSync(new URL('../migrations/0003_pair_images.sql', import.meta.url), 'utf8'));
  return sql;
}

test('storage reservations account for replacements, releases and both ceilings', () => {
  const sql = database();
  const bytes = (scope: string) => sql.prepare('SELECT bytes FROM image_usage WHERE scope=?').get(scope)?.bytes;
  const add = sql.prepare("INSERT INTO pair_images VALUES ('a',?,?,NULL,0)");
  add.run('AB', 100000);
  add.run('XY', 25000);
  assert.equal(bytes('a'), 125000);
  assert.equal(bytes('*'), 125000);
  sql.exec("UPDATE pair_images SET reserved=50000 WHERE pair='AB'");
  sql.exec("UPDATE pair_images SET reserved=0 WHERE pair='XY'");
  assert.equal(bytes('a'), 50000);
  assert.equal(bytes('*'), 50000);
  sql.exec("UPDATE image_usage SET bytes=50000000 WHERE scope='a'");
  assert.throws(() => add.run('AC', 1), /image_storage_quota/);
  assert.equal(bytes('*'), 50000);
  sql.exec("UPDATE image_usage SET bytes=8000000000 WHERE scope='*'");
  assert.throws(() => sql.exec("INSERT INTO pair_images VALUES ('b','CD',1,NULL,0)"), /image_storage_quota/);
  assert.equal(bytes('b'), undefined);
  assert.throws(() => add.run('EF', 100001), /CHECK/);
  sql.close();
});

test('daily image budgets permit the last operation and reject the next', () => {
  const sql = database();
  const put = sql.prepare("INSERT INTO image_traffic VALUES (?,?,date('now'),?)");
  for (const [scope, operation, limit] of [
    ['a', 'write', 600], ['*', 'write', 20000], ['*', 'read', 250000],
  ] as const) {
    put.run(scope, operation, limit);
    assert.throws(() => sql.prepare('UPDATE image_traffic SET total=total+1 WHERE scope=? AND operation=?')
      .run(scope, operation), /image_daily_quota/);
  }
  sql.close();
});

test('visible pairs jump ahead of the backlog, interrupted sync reuses finished downloads', async t => {
  const owner = 'phone';
  const rows = Array.from({ length: 104 }, (_, i) => {
    const pair = String.fromCharCode(65 + Math.floor(i / 26), 65 + i % 26);
    return { seq: i + 1, pair, version: pair, bytes: 2 };
  });
  const clear = prioritizeImages(owner, ['DZ', 'DY', 'DX']);
  const original = globalThis.fetch;
  t.after(() => { globalThis.fetch = original; clear(); });
  const reads: string[] = [];
  let active = true;
  let inFlight = 0, peak = 0;
  globalThis.fetch = async url => {
    const path = new URL(String(url), 'https://example.test');
    if (path.search) {
      const after = Number(path.searchParams.get('after'));
      return Response.json(rows.slice(after, after + 100));
    }
    const pair = path.pathname.slice(-2);
    reads.push(pair);
    peak = Math.max(peak, ++inFlight);
    if (reads.length === 2) active = false;
    await new Promise(resolve => setTimeout(resolve, 5));
    inFlight--;
    return new Response(pair, { headers: { 'X-Image-Version': pair } });
  };
  await syncImages(owner, () => active);
  assert.equal(peak, 2);
  assert.deepEqual(reads.slice().sort(), ['DY', 'DZ']);
  assert.equal(await getMeta(owner + '.imageCursor'), undefined);
  assert.equal(await (await readImage(owner, 'DZ'))?.text(), 'DZ');
  active = true;
  await syncImages(owner, () => active);
  assert.equal(await getMeta(owner + '.imageCursor'), '104');
  assert.equal(peak, 2);
  assert.equal(reads.length, 104);
  assert.equal(new Set(reads).size, 104);
});

test('failed downloads do not skip changes or overwrite a newer local photo', async t => {
  const owner = 'tablet';
  const original = globalThis.fetch;
  globalThis.window = new EventTarget() as Window & typeof globalThis;
  t.after(() => { globalThis.fetch = original; });
  globalThis.fetch = async url => {
    if (String(url).includes('?')) return Response.json([
      { seq: 1, pair: 'AB', version: 'one', bytes: 1 },
      { seq: 2, pair: 'AC', version: 'two', bytes: 1 },
    ]);
    if (String(url).endsWith('AB')) return new Response(null, { status: 503 });
    await saveImage(owner, 'AC', new Blob(['local']));
    return new Response('remote', { headers: { 'X-Image-Version': 'two' } });
  };
  await assert.rejects(syncImages(owner, () => true), /503/);
  assert.equal(await getMeta(owner + '.imageCursor'), undefined);
  assert.equal(await (await readImage(owner, 'AC'))?.text(), 'local');
  assert.ok(await db.imageQueue.get([owner, 'AC']));
  await db.imageQueue.delete([owner, 'AC']);
});

test('quota failures retain edits and a slow upload never clears a newer local change', async t => {
  globalThis.window = new EventTarget() as Window & typeof globalThis;
  const original = globalThis.fetch;
  t.after(() => { globalThis.fetch = original; db.close(); });
  const blob = (value: string) => new Blob([value], {type:'image/webp'});
  const sync = () => syncImages('a', () => true);
  await saveImage('a', 'AB', blob('first'));
  globalThis.fetch = async () => new Response(null, {status:507});
  await assert.rejects(sync(), ImageQuotaError);
  assert.equal(await db.imageQueue.count(),1);
  globalThis.fetch = async (_, init) => {
    if (init?.method === 'PUT') {
      await saveImage('a', 'AB', blob('second'));
      return Response.json({version:'old'});
    }
    return Response.json([{seq:1,pair:'AB',version:'old',bytes:5}]);
  };
  await sync();
  assert.equal(await db.imageQueue.count(),1);
  assert.equal(await (await readImage('a','AB'))?.text(),'second');
  globalThis.fetch = async (_,init) => {
    if (init?.method === 'PUT') {
      assert.equal(await (init.body as Blob).text(),'second');
      return Response.json({version:'new'});
    }
    return Response.json([{seq:2,pair:'AB',version:'new',bytes:6}]);
  };
  await sync();
  assert.equal(await db.imageQueue.count(),0);
  assert.equal(await getMeta('a.imageCursor'),'2');
  globalThis.fetch = async () => Response.json([{seq:3,pair:'AB',version:'removed',bytes:0}]);
  await sync();
  assert.equal(await readImage('a','AB'),undefined);
});

type ImageEnv = { DB: D1Database; PAIR_IMAGES: R2Bucket; APP_ORIGIN: string };
const limit = 100_000;
function reply(status: number, error: string) {
  return Response.json({ error }, { status, headers: { 'Cache-Control': 'no-store' } });
}
function traffic(db: D1Database, scope: string, operation: 'read' | 'write') {
  return db.prepare(`INSERT INTO image_traffic VALUES (?,?,date('now'),1)
    ON CONFLICT(scope,operation) DO UPDATE SET day=excluded.day,
      total=CASE WHEN day=excluded.day THEN total+1 ELSE 1 END`).bind(scope, operation);
}

function imageType(bytes: Uint8Array) {
  const marker = (offset: number, value: string) =>
    [...value].every((char, i) => bytes[offset+i] === char.charCodeAt(0));
  if (bytes.length < 24) return;
  if (marker(0, 'RIFF') && marker(8, 'WEBPVP8') && [32,76,88].includes(bytes[15])) return 'image/webp';
  if (marker(0, '\x89PNG\r\n\x1a\n') && marker(12, 'IHDR')) return 'image/png';
  if (marker(0, '\xff\xd8\xff')) return 'image/jpeg';
}

export async function pairImages(req: Request, env: ImageEnv, owner: string): Promise<Response> {
  const url = new URL(req.url);
  const db = env.DB;
  const headers = { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' };
  if (url.pathname === '/api/pair-images' && req.method === 'GET') {
    const after = Number(url.searchParams.get('after') ?? 0);
    if (!Number.isSafeInteger(after) || after < 0) return reply(400, 'Invalid cursor');
    // At most one row per A-Z pair. Send all metadata in one round trip so
    // a new device can immediately request the card it is displaying.
    const { results } = await db.prepare(
      'SELECT seq,pair,version,bytes FROM image_changes WHERE owner=? AND seq>? ORDER BY seq LIMIT 676'
    ).bind(owner, after).all();
    return Response.json(results, { headers });
  }
  const pair = /^\/api\/pair-images\/([A-Z]{2})$/.exec(url.pathname)?.[1];
  if (!pair) return reply(404, 'Invalid pair');
  const key = 'corners/' + encodeURIComponent(owner) + '/' + pair;
  try {
    if (req.method === 'GET') {
      await traffic(db, '*', 'read').run();
      const object = await env.PAIR_IMAGES.get(key);
      if (!object) return reply(404, 'No image');
      return new Response(object.body, { headers: {
        ...headers, 'Content-Type': object.httpMetadata?.contentType ?? 'application/octet-stream',
        'X-Image-Version': object.customMetadata?.version ?? '',
      } });
    }
    if (req.method !== 'PUT' && req.method !== 'DELETE') return reply(405, 'Invalid method');
    if (req.headers.get('Origin') !== env.APP_ORIGIN) return reply(403, 'Invalid origin');
    let data: Uint8Array | undefined;
    let type: string | undefined;
    if (req.method === 'PUT') {
      const length = Number(req.headers.get('content-length'));
      if (!length || length > limit) return reply(413, 'Image exceeds 100 KB');
      data = new Uint8Array(await req.arrayBuffer());
      if (data.length > limit) return reply(413, 'Image exceeds 100 KB');
      type = imageType(data);
      if (!type || type !== req.headers.get('content-type')) return reply(415, 'Invalid image');
    }
    const size = data?.length ?? 0;
    const version = crypto.randomUUID();
    // A single D1 transaction checks capacity and rate limits before touching R2.
    const reserve = db.prepare(`INSERT INTO pair_images VALUES (?,?,?,?,unixepoch()+120)
      ON CONFLICT(owner,pair) DO UPDATE SET reserved=max(reserved,excluded.reserved),
      lease=excluded.lease, expires=excluded.expires WHERE expires<=unixepoch()`)
      .bind(owner, pair, size, version);
    const [lock] = await db.batch([reserve, traffic(db, owner, 'write'), traffic(db, '*', 'write')]);
    if (!lock.meta.changes) return reply(423, 'Image busy');
    if (data) {
      await env.PAIR_IMAGES.put(key, data, {
        httpMetadata: { contentType: type }, customMetadata: { version },
      });
    } else await env.PAIR_IMAGES.delete(key);

    const [commit] = await db.batch([
      db.prepare(`INSERT OR REPLACE INTO image_changes(owner,pair,version,bytes)
        SELECT owner,pair,lease,? FROM pair_images WHERE owner=? AND pair=? AND lease=?`)
        .bind(size, owner, pair, version),
      db.prepare(`UPDATE pair_images SET reserved=?,lease=NULL,expires=0
        WHERE owner=? AND pair=? AND lease=?`).bind(size, owner, pair, version),
    ]);
    if (!commit.meta.changes) return reply(423, 'Image busy');
    return Response.json({ version }, { headers });
  } catch (err) {
    if (String(err).includes('image_storage_quota')) return reply(507, 'Image storage full');
    if (String(err).includes('image_daily_quota')) return reply(429, 'Daily image limit reached');
    throw err;
  }
}

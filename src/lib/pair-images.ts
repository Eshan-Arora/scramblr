import { db, guest, getMeta, id } from './storage.ts';

// Keep object URLs ephemeral and the local cache separate from the JSON sync queue.
export async function saveImage(owner: string, pair: string, blob: Blob | null) {
  await db.transaction('rw', db.images, db.meta, db.imageQueue, async () => {
    if (owner === guest) owner = (await getMeta('identity')) ?? guest;
    if (blob) await db.images.put({ owner, pair, blob });
    else await db.images.delete([owner, pair]);
    if (owner !== guest) await db.imageQueue.put({ owner, pair, op: id(), remove: !blob });
  });
  window.dispatchEvent(new Event('scramblr-write'));
}

export async function readImage(owner: string, pair: string) {
  return (await db.images.get([owner, pair]))?.blob;
}

export async function compressImage(file: File) {
  const img = new Image();
  img.src = URL.createObjectURL(file);
  try {
    await img.decode();
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d')!;
    const longest = Math.max(img.naturalWidth, img.naturalHeight);
    for (let size = Math.min(768, longest); size >= 1; size = Math.floor(size * .75)) {
      canvas.width = Math.max(1, Math.round(img.naturalWidth * size / longest));
      canvas.height = Math.max(1, Math.round(img.naturalHeight * size / longest));
      context.drawImage(img, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/webp', .83));
      if (blob && blob.size <= 100_000) return blob;
    }
    throw new Error('Image compression failed');
  } finally {
    URL.revokeObjectURL(img.src);
  }
}

type ImageChange = { seq: number; pair: string; version: string; bytes: number };
const endpoint = '/api/pair-images';
// A slot stays occupied until the compressed response has been saved locally.
const maxDownloads = 2;
export class ImageQuotaError extends Error {}

// Recheck the active view whenever a download slot opens. A card can become
// visible while the initial sync is already running.
const priorities = new Map<string, string[]>();
export function prioritizeImages(owner: string, pairs: string[]) {
  priorities.set(owner, pairs);
  return () => {
    if (priorities.get(owner) === pairs) priorities.delete(owner);
  };
}

export async function syncImages(owner: string, active: () => boolean) {
  if (owner === guest || !active()) return;
  async function request(path: string, method = 'GET', body?: Blob) {
    const res = await fetch(endpoint + path, {
      method, body, headers: { 'X-Scramblr-Owner': owner }, cache: 'no-store',
    });
    if (res.status === 429 || res.status === 507) {
      throw new ImageQuotaError(res.status === 429 ? 'Daily image limit reached.' : 'Image storage full.');
    }
    if (!res.ok) throw new Error(String(res.status));
    return res;
  }

  // Process removals first, so a full account can always reclaim space.
  const pending = await db.imageQueue.where({ owner }).toArray();
  pending.sort((a, b) => Number(b.remove) - Number(a.remove));
  for (const { pair, op, remove } of pending) {
    if (!active()) return;
    const key: [string, string] = [owner, pair];
    const image = await db.images.get(key);
    if ((!image && !remove) || (await db.imageQueue.get(key))?.op !== op) continue;
    const res = await request('/' + pair, remove ? 'DELETE' : 'PUT', remove ? undefined : image?.blob);
    const { version } = await res.json();
    await db.transaction('rw', db.imageQueue, db.images, async () => {
      if ((await db.imageQueue.get(key))?.op !== op) return;
      if (!remove) await db.images.update(key, { version });
      await db.imageQueue.delete(key);
    });
  }

  // Collect metadata before downloading, so the active pair can be on any page.
  const key = owner + '.imageCursor';
  const start = Number(await getMeta(key) ?? 0);
  let after = start;
  const remaining = new Map<string, ImageChange>();
  while (active()) {
    const rows: ImageChange[] = await (await request('?after=' + after)).json();
    if (!rows.length) break;
    for (const row of rows) remaining.set(row.pair, row);
    after = rows[rows.length - 1].seq;
    // Older Workers paginate by 100. The current one returns the entire list.
    if (rows.length !== 100) break;
  }
  if (!remaining.size || !active()) return;

  async function download({ pair, version, bytes }: ImageChange) {
    const pk: [string, string] = [owner, pair];
    if (await db.imageQueue.get(pk)) return;
    const current = await db.images.get(pk);
    if (bytes ? current?.version === version : !current) return;
    let blob: Blob | undefined;
    if (bytes) {
      const res = await request('/' + pair);
      if (res.headers.get('X-Image-Version') !== version) throw new Error('Image changed');
      blob = await res.blob();
    }
    await db.transaction('rw', db.images, db.imageQueue, db.meta, async () => {
      if (Number(await getMeta(key) ?? 0) !== start || await db.imageQueue.get(pk)) return;
      if (blob) await db.images.put({ owner, pair, blob, version });
      else await db.images.delete(pk);
    });
  }

  let failed = false;
  async function drain() {
    while (!failed && active() && remaining.size) {
      const pair = priorities.get(owner)?.find(p => remaining.has(p)) ?? remaining.keys().next().value!;
      const row = remaining.get(pair)!;
      remaining.delete(pair);
      try {
        await download(row);
      } catch (error) {
        failed = true;
        throw error;
      }
    }
  }
  const results = await Promise.allSettled(Array.from({ length: Math.min(maxDownloads, remaining.size) }, drain));
  for (const result of results) if (result.status === 'rejected') throw result.reason;

  // Downloads finish out of sequence. Only checkpoint a complete manifest.
  // On interruption, the version check above reuses every completed download.
  if (!remaining.size) {
    await db.transaction('rw', db.meta, async () => {
      if (Number(await getMeta(key) ?? 0) === start) await db.meta.put({ key, value: String(after) });
    });
  }
}

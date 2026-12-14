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
export class ImageQuotaError extends Error {}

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

  const key = owner + '.imageCursor';
  let after = Number(await getMeta(key) ?? 0);
  while (active()) {
    const rows: ImageChange[] = await (await request('?after=' + after)).json();
    if (!rows.length) return;
    for (const { seq, pair, version, bytes } of rows) {
      if (!active()) return;
      const pk: [string, string] = [owner, pair];
      const current = await db.images.get(pk);
      let blob: Blob | undefined;
      if (bytes && current?.version !== version && !(await db.imageQueue.get(pk))) {
        const res = await request('/' + pair);
        // A concurrent replacement can advance the manifest during download.
        if (res.headers.get('X-Image-Version') !== version) throw new Error('Image changed');
        blob = await res.blob();
      }
      await db.transaction('rw', db.images, db.imageQueue, db.meta, async () => {
        if (Number(await getMeta(key) ?? 0) !== after) return;
        if (!(await db.imageQueue.get(pk))) {
          if (!bytes) await db.images.delete(pk);
          else if (blob) await db.images.put({ owner, pair, blob, version });
        }
        await db.meta.put({ key, value: String(seq) });
      });
      after = seq;
    }
    if (rows.length < 100) return;
  }
}

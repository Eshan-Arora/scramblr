<script module lang="ts">
  // Share a single decode slot across the grid, including during fast scrolls.
  let pending = Promise.resolve();
</script>

<script lang="ts">
  import { liveQuery } from 'dexie';
  import { readImage } from '../lib/pair-images';

  let { owner, pair }: { owner: string; pair: string } = $props();
  let canvas: HTMLCanvasElement;
  $effect(() => {
    const user = owner, key = pair;
    const context = canvas.getContext('2d')!;
    const size = canvas.width;
    let revision = 0;
    const sub = liveQuery(() => readImage(user, key)).subscribe(blob => {
      const request = ++revision;
      context.clearRect(0, 0, size, size);
      if (!blob) return;
      pending = pending.then(async () => {
        if (revision !== request) return;
        const bitmap = await createImageBitmap(blob);
        try {
          if (revision !== request) return;
          const scale = size / Math.max(bitmap.width, bitmap.height);
          const w = bitmap.width * scale, h = bitmap.height * scale;
          context.drawImage(bitmap, (size - w) / 2, (size - h) / 2, w, h);
        } finally {
          bitmap.close();
        }
      }).catch(() => { /* A broken image must not block the rest of the grid. */ });
    });
    return () => { revision++; sub.unsubscribe(); };
  });
</script>

<canvas bind:this={canvas} width="108" height="108" aria-hidden="true"></canvas>
<style>
  canvas { width:36px; height:36px; border-radius:4px; }
</style>

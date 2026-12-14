<script lang="ts">
  import { liveQuery } from 'dexie';
  import { readImage } from '../lib/pair-images';
  let { owner, pair }: { owner: string; pair: string } = $props();
  let url = $state('');
  $effect(() => {
    const user = owner, key = pair;
    let current = '';
    url = '';
    const sub = liveQuery(() => readImage(user, key)).subscribe(blob => {
      if (current) URL.revokeObjectURL(current);
      current = blob ? URL.createObjectURL(blob) : '';
      url = current;
    });
    return () => {
      sub.unsubscribe();
      if (current) URL.revokeObjectURL(current);
    };
  });
</script>
{#if url}<img src={url} alt={pair} loading="lazy" />{/if}
<style>
  img { display:block; width:100%; height:100%; object-fit:contain; min-height:0; border-radius:4px; }
</style>

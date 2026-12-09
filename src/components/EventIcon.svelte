<script lang="ts">
  import { pieceOrbit } from '../lib/events';
  let { id }: { id: string } = $props();
</script>
<span aria-hidden="true" class={'cubing-icon ' + (id === 'fto' ? 'unofficial-fto' : 'event-' + (pieceOrbit(id) ? '333' : id))}></span>
<style>
  span { display:inline-block; font-size:18px; line-height:1; color:var(--muted); }
</style>

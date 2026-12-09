<script lang="ts">
  import { onMount } from 'svelte';
  import { pieceOrbit } from '../lib/events';
  import type { ExperimentalSVGAnimator } from 'cubing/twisty';

  let { eventId, label, scramble }: { eventId: string; label: string; scramble: string } = $props();
  let host: HTMLDivElement;
  let drawing = $state.raw<ExperimentalSVGAnimator>();
  let failed = $state(false);

  onMount(() => {
    let mounted = true;
    async function load() {
      const [{ eventInfo, puzzles }, { ExperimentalSVGAnimator }] = await Promise.all([
        import('cubing/puzzles'), import('cubing/twisty')
      ]);
      const event = eventInfo(pieceOrbit(eventId) ? '333' : eventId);
      if (!event) throw new Error('Unknown event');
      const puzzle = puzzles[event.puzzleID];
      const [model, svg] = await Promise.all([puzzle.kpuzzle(), puzzle.svg()]);
      if (mounted) drawing = new ExperimentalSVGAnimator(model, svg);
    }
    void load().catch(() => { if (mounted) failed = true; });
    return () => { mounted = false; };
  });

  $effect(() => {
    if (!drawing) return;
    try {
      drawing.drawPattern(drawing.kpuzzle.defaultPattern().applyAlg(scramble));
      if (drawing.wrapperElement.parentNode !== host) host.replaceChildren(drawing.wrapperElement);
      failed = false;
    } catch {
      host.replaceChildren();
      failed = true;
    }
  });
</script>

<div class="diagram" role="img" aria-label={failed ? 'Scramble diagram unavailable' : label + ' scramble diagram'} bind:this={host}></div>
<style>
  .diagram { width:clamp(134.4px,26.4cqw,268.8px); aspect-ratio:4/3; pointer-events:none; }
  .diagram :global(.svg-wrapper), .diagram :global(svg) { display:block; width:100%; height:100%; }
  .diagram :global(.hint-facelet) { display:none; }
</style>

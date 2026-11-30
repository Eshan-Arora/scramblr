<script lang="ts">
  import { onMount } from 'svelte';
  import { ScrambleHistory } from '../lib/scramble-history.svelte';
  import ScrambleText from './ScrambleText.svelte';
  import EventPicker from './EventPicker.svelte';
  import { isEditing } from '../lib/shortcuts';
  let { active }: { active: boolean } = $props();
  const scrambles = new ScrambleHistory('scramble');
  let pickerOpen = $state(false);
  function keydown(e: KeyboardEvent) {
    if (active && !pickerOpen && !e.repeat && !e.metaKey && !e.ctrlKey && !e.shiftKey && !isEditing(e.target) && !(e.target instanceof HTMLElement && e.target.closest('nav,[role="dialog"],[role="combobox"]')) && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
      e.preventDefault(); if (e.key === 'ArrowLeft') scrambles.previous(); else void scrambles.advance(); return;
    }
    if (!active || pickerOpen || isEditing(e.target) || e.target instanceof HTMLButtonElement || e.code !== 'Space' || e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
    e.preventDefault(); void scrambles.advance();
  }
  onMount(() => { void scrambles.advance(); return () => scrambles.dispose(); });
</script>
<svelte:window onkeydown={keydown} />
<section class="scramble-page" aria-label="Scramble generator">
  <EventPicker {active} event={scrambles.event} select={event => scrambles.select(event)} bind:open={pickerOpen} />
  <ScrambleText {scrambles} />
  <button class="counter" disabled={scrambles.busy} onclick={() => scrambles.advance()} aria-label={scrambles.failed ? 'Retry scramble' : 'Next scramble'} title="Next scramble">{scrambles.failed ? 'Retry' : Math.max(scrambles.position, 0)} →</button>
</section>
<style>
  .scramble-page { position:relative; padding:clamp(110px, 24svh, 280px) 24px 40px; text-align:center; container-type:inline-size; }
  .counter { display:block; margin:24px auto 0; border:0; background:transparent; color:var(--muted); font-size:16px; }
  @media (max-width: 767px) { .scramble-page { position:relative; min-height:100svh; padding:clamp(90px, 18svh, 160px) 24px 32px; } }
</style>

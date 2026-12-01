<script lang="ts">
  import { onMount } from 'svelte';
  import { ScrambleHistory } from '../lib/scramble-history.svelte';
  import ScrambleDiagram from './ScrambleDiagram.svelte';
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
  <div class="moves-area">
    <div class="moves">
      <ScrambleText {scrambles} />
      <button class="counter" disabled={scrambles.busy} onclick={() => scrambles.advance()} aria-label={scrambles.failed ? 'Retry scramble' : 'Next scramble'} title="Next scramble">{scrambles.failed ? 'Retry' : Math.max(scrambles.position, 0)}</button>
    </div>
  </div>
  {#if active && scrambles.position >= 0 && !scrambles.failed}
    {#key scrambles.event.id}
      <ScrambleDiagram eventId={scrambles.event.id} label={scrambles.event.label} scramble={scrambles.text} />
    {/key}
  {/if}
</section>
<style>
  .scramble-page {
    --top-space:clamp(110px,24svh,280px);
    display:grid;
    grid-template-rows:minmax(0,1fr) auto;
    position:relative;
    height:100dvh;
    padding:calc(max(12px,env(safe-area-inset-top)) + 52px) 24px 40px;
    text-align:center;
    container-type:inline-size;
  }
  .moves-area { display:flex; flex-direction:column; min-height:0; }
  .moves-area::before { content:''; flex:0 1 calc(var(--top-space) - 64px); }
  .moves { flex:none; max-height:100%; overflow:auto; padding:4px; }
  .scramble-page :global(.diagram) { justify-self:end; max-width:40dvh; }
  .counter { display:block; margin:24px auto 12px; border:0; background:transparent; color:var(--muted); font-size:16px; }
  @media (max-width:767px) {
    .scramble-page { --top-space:clamp(90px,18svh,160px); padding-bottom:max(32px,env(safe-area-inset-bottom)); }
  }
</style>

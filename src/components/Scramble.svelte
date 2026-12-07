<script lang="ts">
  import { onDestroy, untrack } from 'svelte';
  import { ScrambleHistory } from '../lib/scramble-history.svelte';
  import ScrambleDiagram from './ScrambleDiagram.svelte';
  import ScrambleText from './ScrambleText.svelte';
  import EventPicker from './EventPicker.svelte';
  import { mobileControls } from '../lib/mobile';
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
  let started = false;
  $effect(() => {
    if (active && !started) {
      started = true;
      untrack(() => void scrambles.advance());
    }
  });
  onDestroy(() => scrambles.dispose());
</script>
<svelte:window onkeydown={keydown} />
<section class="scramble-page" class:mobile={mobileControls.current} aria-label="Scramble generator">
  <button class="advance-area" tabindex="-1" aria-label="Generate next scramble" disabled={!active || pickerOpen || scrambles.busy} onclick={() => scrambles.advance()}></button>
  {#if mobileControls.current}<ScrambleText {scrambles} compact />{/if}
  <EventPicker {active} event={scrambles.event} select={event => scrambles.select(event)} bind:open={pickerOpen} />
  <div class="moves-area">
    <div class="moves">
      {#if mobileControls.current}
        <p class="mobile-text" class:long={scrambles.text.length > 150}>{scrambles.failed ? 'Couldn’t generate a scramble.' : scrambles.text}</p>
      {:else}<ScrambleText {scrambles} />{/if}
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
  .advance-area { position:absolute; inset:0; width:100%; height:100%; border:0; background:transparent; }
  .advance-area,.counter { -webkit-tap-highlight-color:transparent; -webkit-touch-callout:none; -webkit-user-select:none; user-select:none; }
  .moves-area { pointer-events:none; display:flex; flex-direction:column; min-height:0; }
  .moves-area::before { content:''; flex:0 1 calc(var(--top-space) - 64px); }
  .moves { flex:none; max-height:100%; overflow:auto; padding:4px; }
  .scramble-page :global(.diagram) { justify-self:end; max-width:40dvh; }
  .counter { position:relative; pointer-events:auto; display:block; margin:24px auto 12px; border:0; background:transparent; color:var(--muted); font-size:16px; }
  .mobile {
    position:fixed; inset:0; overflow:clip; overscroll-behavior:none;
    display:flex; flex-direction:column; align-items:center;
    padding:calc(max(12px,env(safe-area-inset-top)) + 52px) 12px max(12px,env(safe-area-inset-bottom));
  }
  :global(main.with-sidebar) .mobile { left:var(--sidebar-width); }
  .mobile .advance-area,.mobile .counter { touch-action:pinch-zoom; }
  .mobile .moves-area { flex:1 0 auto; width:100%; justify-content:center; }
  .mobile .moves-area::before { display:none; }
  .mobile .moves { overflow:visible; }
  .mobile-text { margin:0; white-space:pre-line; font:700 24px/1.5 var(--font-mono); user-select:none; -webkit-user-select:none; }
  .mobile-text.long { font-size:clamp(16px,4.6vw,21px); line-height:1.35; }
  .mobile .counter { margin:4px auto; }
  .mobile :global(.diagram) { flex:0 1 auto; min-height:0; width:min(100%,280px,48dvh); max-width:none; }
  @media (orientation:landscape) and (max-height:540px) {
    .mobile { flex-direction:row; gap:12px; }
    .mobile .moves-area { flex:1; min-width:0; }
    .mobile-text.long { font-size:16px; line-height:1.25; }
    .mobile .counter { position:absolute; right:12px; bottom:8px; }
    .mobile :global(.diagram) { width:min(18vw,150px); }
  }
</style>

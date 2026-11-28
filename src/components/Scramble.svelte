<script lang="ts">
  import { onMount } from 'svelte';
  import { ScrambleHistory } from '../lib/scramble-history.svelte';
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
  <button type="button" onclick={() => scrambles.advance()} onkeydown={e => { if (e.repeat && (e.code === 'Space' || e.key === 'Enter')) e.preventDefault(); }} aria-disabled={scrambles.busy} title="New scramble" class:error={scrambles.failed} class="scramble" class:single={scrambles.event.label.startsWith('3×3')} style:--characters={Math.max(scrambles.text.length, 1)} aria-live="polite" aria-label={scrambles.event.label + ' scramble'}>{scrambles.failed ? 'Couldn’t generate a scramble. Try again.' : scrambles.text}</button>
  <span class="counter" aria-label={`Scramble ${Math.max(scrambles.position, 0)}`}>{Math.max(scrambles.position, 0)}</span>
</section>
<style>
  .scramble-page { position:relative; padding:clamp(110px, 24svh, 280px) 24px 40px; text-align:center; container-type:inline-size; }
  .scramble { font-family:var(--font-mono); -webkit-tap-highlight-color:transparent; appearance:none; display:block; width:100%; border:0; padding:0; background:transparent; margin:0; font-weight:700; line-height:1.7; white-space:pre-line; font-size:clamp(24px, 3vw, 32px); }
  .counter { display:block; margin-top:24px; color:var(--muted); font-size:16px; }
  .error { font-size:18px; white-space:normal; }
  @media (min-width:768px) { .single { white-space:nowrap; font-size:min(32px, calc(100cqw / (var(--characters) * .61))); } }
  @media (max-width: 767px) { .scramble-page { position:relative; min-height:100svh; padding:clamp(90px, 18svh, 160px) 24px 32px; } .scramble::after { content:""; position:absolute; inset:0; } .scramble { white-space:pre-line; font-size:24px; overflow-wrap:normal; } }
</style>

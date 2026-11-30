<script lang="ts">
  import { onDestroy } from 'svelte';
  import type { ScrambleHistory } from '../lib/scramble-history.svelte';
  let { scrambles, idle = true }: { scrambles: ScrambleHistory; idle?: boolean } = $props();
  let feedback = $state('');
  let timeout: ReturnType<typeof setTimeout>;
  async function copy(e: MouseEvent) {
    if (e.detail > 0 && e.currentTarget instanceof HTMLElement) e.currentTarget.closest('main')?.focus({ preventScroll: true });
    try {
      await navigator.clipboard.writeText(scrambles.text);
      feedback = 'Copied';
    } catch { feedback = 'Couldn’t copy scramble'; }
    clearTimeout(timeout);
    timeout = setTimeout(() => feedback = '', 1500);
  }
  onDestroy(() => clearTimeout(timeout));
</script>
<div class="scramble-line" class:idle>
  <button class="scramble" class:single={scrambles.event.label.startsWith('3×3')} style:--characters={Math.max(scrambles.text.length, 1)}
    disabled={!idle || scrambles.busy || scrambles.failed} onclick={copy} title="Copy scramble" aria-label={'Copy ' + scrambles.event.label + ' scramble: ' + scrambles.text}>
    {scrambles.failed ? 'Couldn’t generate a scramble.' : scrambles.text}
  </button>
  <span role="status">{feedback}</span>
</div>
<style>
  .scramble-line { position:relative; pointer-events:none; }
  .idle { z-index:1; }
  .idle button { pointer-events:auto; }
  .scramble { font-family:var(--font-mono); appearance:none; display:block; margin:0 auto; max-width:100%; border:0; padding:0; background:transparent; font-weight:700; line-height:1.7; white-space:pre-line; font-size:clamp(24px,3vw,32px); }
  .scramble:disabled { opacity:1; }
  span { position:absolute; inset:100% 0 auto; font-size:13px; color:var(--muted); }
  @media (min-width:768px) { .single { white-space:nowrap; font-size:min(32px,calc(100cqw / (var(--characters) * .61))); } }
  @media (max-width:767px) { .scramble { font-size:24px; } }
</style>

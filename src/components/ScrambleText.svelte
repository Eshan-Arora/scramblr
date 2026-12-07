<script lang="ts">
  import { onDestroy } from 'svelte';
  import { copyText } from '../lib/clipboard';
  import type { ScrambleHistory } from '../lib/scramble-history.svelte';
  let { scrambles, idle = true, compact = false }: { scrambles: ScrambleHistory; idle?: boolean; compact?: boolean } = $props();
  let feedback = $state('');
  let timeout: ReturnType<typeof setTimeout>;
  async function copy(e: MouseEvent) {
    if (e.detail > 0 && e.currentTarget instanceof HTMLElement) e.currentTarget.closest('main')?.focus({ preventScroll: true });
    try {
      await copyText(scrambles.text);
      feedback = 'Copied';
    } catch { feedback = 'Couldn’t copy scramble'; }
    clearTimeout(timeout);
    timeout = setTimeout(() => feedback = '', 1500);
  }
  onDestroy(() => clearTimeout(timeout));
</script>
<div class="scramble-line" class:idle class:compact>
  <button class="scramble" class:icon={compact} class:single={scrambles.event.label.startsWith('3×3')} style:--characters={Math.max(scrambles.text.length, 1)}
    disabled={!idle || scrambles.busy || scrambles.failed} onclick={copy} title="Copy scramble" aria-label={'Copy ' + scrambles.event.label + (compact ? ' scramble' : ' scramble: ' + scrambles.text)}>
    {#if compact}
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><rect x="8" y="8" width="12" height="13" rx="2"/><path d="M15 5V4a1 1 0 0 0-1-1H5a2 2 0 0 0-2 2v10a1 1 0 0 0 1 1h1"/></svg>
    {:else}{scrambles.failed ? 'Couldn’t generate a scramble.' : scrambles.text}{/if}
  </button>
  <span role="status">{feedback}</span>
</div>
<style>
  .scramble-line { position:relative; pointer-events:none; }
  .idle { z-index:2; }
  .idle button { pointer-events:auto; }
  .scramble { font-family:var(--font-mono); appearance:none; display:block; margin:0 auto; max-width:100%; border:0; padding:0; background:transparent; font-weight:700; line-height:1.7; white-space:pre-line; font-size:clamp(24px,3vw,32px); }
  @media (any-pointer:coarse) {
    .scramble-line { -webkit-user-select:none; user-select:none; -webkit-touch-callout:none; -webkit-tap-highlight-color:transparent; }
  }
  .compact { position:absolute; top:max(12px,env(safe-area-inset-top)); left:62px; }
  .scramble.icon { width:44px; display:grid; place-items:center; color:var(--accent); }
  .compact span { right:auto; white-space:nowrap; }
  .scramble:disabled { opacity:1; }
  span { position:absolute; inset:100% 0 auto; font-size:13px; color:var(--muted); }
  @media (min-width:768px) { .single { white-space:nowrap; font-size:min(32px,calc(100cqw / (var(--characters) * .61))); } }
  @media (max-width:767px) { .scramble { font-size:24px; } }
</style>

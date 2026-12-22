<script lang="ts">
  import { onDestroy } from 'svelte';
  import { copyText } from '../lib/clipboard';
  import type { Solve, Penalty } from '../lib/sessions.svelte';
  let { solve, toggle, remove, canRemove }: { solve: Solve; toggle: (penalty: Penalty) => void; remove: () => void; canRemove: boolean } = $props();
  const penalties = ['+2', 'DNF'] as const;
  let feedback = $state('');
  let timeout: ReturnType<typeof setTimeout>;
  async function copy() {
    try {
      await copyText(solve.scramble);
      feedback = 'Copied';
    } catch { feedback = 'Copy failed'; }
    clearTimeout(timeout);
    timeout = setTimeout(() => feedback = '', 1500);
  }
  onDestroy(() => clearTimeout(timeout));
</script>
<div class="actions">
  {#each penalties as penalty}
    <button type="button" aria-pressed={solve.penalty === penalty} onclick={() => toggle(penalty)}>{penalty}</button>
  {/each}
  <button class="trash" type="button" aria-label="Delete solve" title="Delete solve" disabled={!canRemove} onclick={remove}>
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7"/></svg>
  </button>
  <span role="status">{feedback}</span>
  <button type="button" class="copy" aria-label="Copy saved scramble" title="Copy scramble" onclick={copy}>
    <svg width="15" height="15" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><rect x="7" y="7" width="10" height="11" rx="2"/><path d="M12 5V4a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h1"/></svg>
  </button>
</div>
<style>
  .actions { display:flex; align-items:center; gap:4px; margin:0 4px 8px; }
  button { background:transparent; border:1px solid var(--line); border-radius:4px; padding:4px 8px; font-size:13px; }
  button[aria-pressed="true"] { color:var(--accent); border-color:var(--accent); background:var(--accent-soft); }
  span { margin-left:auto; color:var(--muted); font-size:12px; }
  .copy { display:grid; place-items:center; color:var(--muted); border-color:transparent; }
  @media (hover:hover) { .copy:hover { color:var(--accent); background:var(--accent-soft); } }
  .trash { display:grid; place-items:center; color:var(--muted); }
  @media (hover:hover) { .trash:hover:enabled { color:var(--error); border-color:currentColor; } }
  @media(pointer:fine) { button { min-height:30px; } }
  @media(pointer:coarse) { button { min-width:44px; } }
</style>

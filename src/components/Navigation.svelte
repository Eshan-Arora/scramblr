<script lang="ts">
  import { account } from '../lib/account.svelte';
  import { guest } from '../lib/storage';
  import type { PageLink, Page } from '../lib/navigation';
  let { pages, current, navigate, modifier, leave, openAccount, embedded = false }: {
    pages: PageLink[]; embedded?: boolean; current: Page; navigate: (page: Page, keyboard?: boolean) => void;
    modifier: string; leave: () => void; openAccount: () => void;
  } = $props();
  let nav: HTMLElement;
  function keydown(e: KeyboardEvent) {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); leave(); return; }
    if (!['ArrowUp', 'ArrowDown', 'Home', 'End'].includes(e.key)) return;
    e.preventDefault();
    const index = pages.findIndex(page => page.id === current);
    const next = e.key === 'Home' ? 0 : e.key === 'End' ? pages.length - 1 : (index + (e.key === 'ArrowDown' ? 1 : -1) + pages.length) % pages.length;
    navigate(pages[next].id, true);
    nav.querySelectorAll<HTMLButtonElement>('button')[next]?.focus();
  }
</script>
<nav class:embedded bind:this={nav} aria-label="Main navigation">
  {#if !embedded}<span class="wordmark">scramblr</span>{/if}
  {#each pages as page}
    {#if page.id === 'positions'}<span class="section-label">Blind Training</span>{/if}
    <button onkeydown={keydown} class:settings-link={page.id === 'settings'} class:chosen={current === page.id} aria-current={current === page.id ? 'page' : undefined} onclick={() => navigate(page.id)}>{page.label}{#if page.id === 'settings'}<kbd>{modifier},</kbd>{/if}</button>
  {/each}
  <button onclick={openAccount}>{account.owner===guest?'Sign in':'Account'}</button>
</nav>
<style>
  nav { display:flex; flex-direction:column; gap:4px; height:100%; padding:24px 12px; overflow:auto; }
  .embedded { padding:6px 12px 12px; scroll-padding-block:6px; flex:1; min-height:0; }
  .wordmark { padding:4px 12px 30px; font-weight:700; font-size:18px; }
  button { text-align:left; padding:12px; border:0; border-radius:5px; background:transparent; display:flex; align-items:center; justify-content:space-between; }
  @media (hover:hover) { button:hover { background:var(--subtle); } }
  .chosen { color:var(--accent); background:var(--accent-soft); font-weight:700; }
  .section-label { padding:24px 12px 6px; font-size:12px; color:var(--muted); }
  .settings-link { margin-top:auto; }
  kbd { font:12px var(--font); color:var(--muted); }
</style>

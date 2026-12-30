<script lang="ts">
  import { onMount, tick } from 'svelte';
  import { label, optionsFor, plan, selected } from '../lib/three-style';
  import type { CommCard } from '../lib/comm-card';
  import type { Settings } from '../lib/settings';

  let { cards, settings }: { cards: Map<string, CommCard>; settings: Settings } = $props();
  let dialog: HTMLDialogElement;
  let pair = $state('');
  const display = (key: string) => label(key, settings);
  const letters = $derived([...new Set(plan.join(''))].sort((a, b) => display(a).localeCompare(display(b))));
  const algs = $derived(new Map(plan.map(key => [
    key, (selected(key, cards) ?? optionsFor(key, cards)[0])[0]
  ])));

  onMount(() => {
    if (new URLSearchParams(location.search).has('algs')) open();
  });

  export function open() {
    const first = letters[0];
    pair = first + letters.find(second => algs.has(first + second));
    dialog.showModal();
  }

  function close() {
    pair = '';
    const url = new URL(location.href);
    if (url.searchParams.has('algs')) {
      url.searchParams.delete('algs');
      history.replaceState(history.state, '', url);
    }
  }

  async function select(key: string, focus = false) {
    pair = key;
    await tick();
    const cell = dialog.querySelector<HTMLButtonElement>('[aria-pressed=true]');
    if (focus) cell?.focus({ preventScroll: true });
    cell?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }

  function navigate(e: KeyboardEvent) {
    if (e.metaKey || e.ctrlKey || e.altKey || !e.key.startsWith('Arrow')) return;
    e.preventDefault();
    const row = e.key === 'ArrowUp' || e.key === 'ArrowDown';
    const step = e.key === 'ArrowUp' || e.key === 'ArrowLeft' ? -1 : 1;
    const start = letters.indexOf(pair[row ? 0 : 1]);
    for (let i = 1; i < letters.length; i++) {
      const letter = letters[(start + step * i + letters.length) % letters.length];
      const key = row ? letter + pair[1] : pair[0] + letter;
      if (algs.has(key)) return select(key, true);
    }
  }
</script>

<dialog bind:this={dialog} aria-label="All algs" onkeydown={navigate} onclose={close}>
  {#if pair}
    <header>
      <div aria-live="polite" aria-atomic="true">
        <strong>{display(pair)}</strong>
        <code>{algs.get(pair)}</code>
      </div>
      <button aria-label="Close all algs" onclick={() => dialog.close()}>×</button>
    </header>
    <div class="sheet">
      <table aria-label="First letter down, second letter across">
        <thead>
          <tr>
            <th class="corner" aria-label="First letter down, second letter across"></th>
            {#each letters as b}
              <th scope="col" class:active={pair[1] === b}>{display(b)}</th>
            {/each}
          </tr>
        </thead>
        <tbody>
          {#each letters as a}
            <tr>
              <th scope="row" class:active={pair[0] === a}>{display(a)}</th>
              {#each letters as b}
                {@const key = a + b}
                {@const alg = algs.get(key)}
                <td class:blank={!alg}>
                  {#if alg}
                    <button aria-label={display(key) + ' ' + alg} aria-pressed={pair === key}
                      tabindex={pair === key ? 0 : -1} onclick={() => select(key)}>{alg.replace(': ', ':\n')}</button>
                  {/if}
                </td>
              {/each}
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
  {/if}
</dialog>

<style>
  dialog { width:100%; height:100dvh; max-width:none; max-height:none; padding:0; margin:0; border:0; color:var(--ink); overflow:hidden; }
  dialog[open] { display:flex; flex-direction:column; }
  header, header div { display:flex; align-items:center; gap:18px; }
  header { flex:none; justify-content:space-between; padding:max(8px,env(safe-area-inset-top)) 12px 8px 22px; border-bottom:1px solid var(--line); }
  strong { font-size:20px; color:var(--accent); }
  code { font:600 18px/1.4 var(--font-mono); text-wrap:balance; }
  dialog button { padding:0; border:none; background:none; }
  header button { width:44px; flex:none; font-size:25px; color:var(--muted); border-radius:6px; }
  .sheet { --axis:38px; flex:1; overflow:auto; overscroll-behavior:contain; scroll-padding:var(--axis) 0 0 var(--axis); padding-bottom:env(safe-area-inset-bottom); }
  table { width:100%; border-spacing:0; }
  th, td { padding:0; border-right:1px solid var(--line); border-bottom:1px solid var(--line); }
  th { position:sticky; z-index:1; background:#f7f9f8; color:var(--muted); font-size:13px; }
  thead th { top:0; height:var(--axis); }
  tbody th, .corner { left:0; width:var(--axis); min-width:var(--axis); }
  .corner { z-index:2; }
  th.active { color:var(--accent); background:#dcece4; }
  td { height:1px; }
  td.blank { background:#f3f5f4; }
  td button { width:100%; height:100%; min-width:150px; min-height:54px; padding:7px 9px; font:13px/1.4 ui-monospace,Menlo,monospace; white-space:pre-line; text-wrap:balance; }
  @media(hover:hover) { dialog button:hover { background:var(--subtle); } }
  td button[aria-pressed=true] { background:var(--accent-soft); box-shadow:inset 0 0 0 2px var(--accent); color:var(--accent); }
  dialog button:focus-visible { outline:2px solid var(--accent); outline-offset:-2px; }
  @media(max-width:767px) {
    header, header div { gap:10px; }
    header { min-height:68px; padding: max(6px,env(safe-area-inset-top)) 4px 6px 14px; }
    strong { font-size:18px; }
    code { font-size:15px; }
    .sheet { --axis:32px; scroll-snap-type:x proximity; }
    th[scope=col] { scroll-snap-align:none start; }
    td button { min-width:clamp(96px,calc((100vw - var(--axis)) / 3 - 1px),140px); padding:5px 3px; font-size:clamp(11px,3.2vw,12px); }
  }
</style>

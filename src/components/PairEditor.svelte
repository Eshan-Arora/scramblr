<script lang="ts">
  import { SvelteSet } from 'svelte/reactivity';
  import type { cornerGrid, Pair } from '../lib/letter-pairs';
  import { wordLimit } from '../lib/letter-pairs';
  import { compressImage, prioritizeImages, saveImage } from '../lib/pair-images';
  import PairImage from './PairImage.svelte';
  import PairThumbnail from './PairThumbnail.svelte';

  let { owner, grid, hide, filter, words, images, save, blocked }: {
    owner: string; grid: ReturnType<typeof cornerGrid>; hide: boolean; filter: (value: boolean) => void;
    words: Map<string, Pair>; images: Set<string>; save: (key: string, word: string) => Promise<void>;
    blocked: boolean;
  } = $props();

  let focused = $state('');
  let selected = $state('');
  let previewOpen = $state(false);
  let error = $state('');
  let uploading = $state(false);
  let file: HTMLInputElement;
  let dialog: HTMLDialogElement;
  let table: HTMLTableElement;
  const visible = new SvelteSet<string>();

  $effect(() => {
    const user = owner;
    const cells = grid.pairs;
    let clear = () => {};
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        const pair = entry.target.getAttribute('data-pair')!;
        if (entry.isIntersecting) visible.add(pair);
        else visible.delete(pair);
      }
      clear();
      clear = prioritizeImages(user, [...visible]);
    });
    for (const button of table.querySelectorAll('button[data-pair]')) {
      if (cells.has(button.getAttribute('data-pair')!)) observer.observe(button);
    }
    return () => { observer.disconnect(); visible.clear(); clear(); };
  });

  async function update(key: string, input: HTMLInputElement) {
    const word = input.value.trim();
    input.value = word;
    if (word === (words.get(key)?.word ?? '')) return;
    try {
      await save(key, word);
      error = '';
    } catch {
      error = 'Couldn’t save ' + key + '.';
    }
  }
  function selectImage(key: string) {
    selected = key;
    if (images.has(key)) {
      previewOpen = true;
      dialog.showModal();
    }
    else file.click();
  }
  async function replace(image: File | null) {
    const key = selected;
    dialog.close();
    uploading = true;
    error = '';
    try {
      await saveImage(owner, key, image && await compressImage(image));
    } catch {
      error = 'Couldn’t save image for ' + key + '.';
    } finally {
      uploading = false;
      file.value = '';
    }
  }
  function move(event: KeyboardEvent, pair: string) {
    if (event.isComposing || event.metaKey || event.ctrlKey || event.altKey) return;
    const { key, shiftKey } = event;
    const input = event.currentTarget as HTMLInputElement;
    if (key === 'ArrowLeft' && input.selectionStart !== 0) return;
    if (key === 'ArrowRight' && input.selectionEnd !== input.value.length) return;
    if (!['Enter', 'ArrowDown', 'ArrowUp', 'ArrowLeft', 'ArrowRight'].includes(key)) return;
    const vertical = key === 'Enter' || key === 'ArrowDown' || key === 'ArrowUp';
    const direction = key === 'ArrowUp' || key === 'ArrowLeft' || (key === 'Enter' && shiftKey) ? -1 : 1;
    event.preventDefault();
    let index = grid.letters.indexOf(pair[vertical ? 0 : 1]) + direction;
    while (grid.letters[index]) {
      const next = vertical ? grid.letters[index] + pair[1] : pair[0] + grid.letters[index];
      const target = table.querySelector<HTMLInputElement>('input[aria-label="' + next + '"]');
      if (target) { target.focus(); target.select(); return; }
      index += direction;
    }
    if (key === 'Enter') input.blur();
  }
  function escape(event: KeyboardEvent) {
    if (event.key === 'Escape' && !event.defaultPrevented && !event.isComposing && !blocked && !dialog.open) {
      (document.activeElement as HTMLElement)?.blur();
      location.hash = 'letter-pairs';
    }
  }
</script>

<svelte:window onkeydown={escape} />
<section aria-label="Edit letter pairs">
  <header>
    <a href="#letter-pairs" aria-label="Back to training" title="Back to training">
      <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true">
        <path d="M17 10H3m6-6-6 6 6 6" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" />
      </svg>
    </a>
    <label>Hide buffer &amp; same piece<input type="checkbox" role="switch" checked={hide} onchange={e => filter(e.currentTarget.checked)} /></label>
  </header>
  {#if error}<p role="alert">{error}</p>{/if}
  <div class="sheet">
    <table bind:this={table} aria-label="Corner letter pairs">
      <thead><tr>
        <th class="origin">{focused}</th>
        {#each grid.letters as b (b)}
          <th scope="col" class:active={focused[1] === b}>{b}</th>
        {/each}
      </tr></thead>
      <tbody>
        {#each grid.letters as a (a)}
          <tr>
            <th scope="row" class:active={focused[0] === a}>{a}</th>
            {#each grid.letters as b (b)}
              {@const pair = a+b}
              {@const filled = images.has(pair)}
              {#if grid.pairs.has(pair)}
                <td>
                  <div class="cell">
                    <input aria-label={pair} value={words.get(pair)?.word ?? ''} maxlength={wordLimit}
                      autocomplete="off" autocorrect="off" spellcheck="false" autocapitalize="off"
                      onfocus={() => focused = pair} onblur={() => focused = ''}
                      onchange={e => update(pair, e.currentTarget)} onkeydown={e => move(e, pair)} />
                    <button data-pair={pair} aria-label={(filled ? 'Edit' : 'Add') + ' image for ' + pair}
                      onclick={() => selectImage(pair)} disabled={uploading}>
                      {#if filled}
                        {#if visible.has(pair)}<PairThumbnail {owner} {pair} />{/if}
                      {:else}<svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
                        <path d="M8 2.5v11M2.5 8h11" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" />
                      </svg>{/if}
                    </button>
                  </div>
                </td>
              {:else}
                <td class="excluded" aria-disabled="true"></td>
              {/if}
            {/each}
          </tr>
        {/each}
      </tbody>
    </table>
  </div>
  <input hidden type="file" accept="image/*" bind:this={file} aria-label="Choose image"
    onchange={() => { if (file.files?.[0]) void replace(file.files[0]); }} />
  <dialog bind:this={dialog} aria-label="Edit image" onclose={() => previewOpen = false}>
    {#if previewOpen && images.has(selected)}
      <div class="preview"><PairImage {owner} pair={selected} /></div>
      <footer>
        <button class="quiet remove" onclick={() => replace(null)}>Remove</button>
        <button class="quiet" onclick={() => { dialog.close(); file.click(); }}>Replace</button>
        <button class="quiet" onclick={() => dialog.close()}>Done</button>
      </footer>
    {/if}
  </dialog>
</section>

<style>
  section { height:100dvh; padding:18px 24px max(18px,env(safe-area-inset-bottom)); display:flex; flex-direction:column; gap:16px; }
  header, label, footer { display:flex; align-items:center; gap:12px; }
  header { justify-content:space-between; margin-left:44px; }
  :global(.with-sidebar) header { margin-left:0; }
  label { font-size:14px; cursor:pointer; }
  input[role=switch] { appearance:none; width:40px; flex:none; min-height:24px; height:24px; padding:2px; margin:10px 0; border:0; border-radius:20px; background:#a4ada6; cursor:pointer; }
  input[role=switch]::before { content:''; display:block; width:20px; height:20px; border-radius:50%; background:white; }
  input[role=switch]:checked { background:var(--accent); }
  input[role=switch]:checked::before { transform:translateX(16px); }
  a { width:44px; height:44px; border-radius:5px; text-decoration:none; display:grid; place-items:center; color:var(--accent); }
  @media (hover:hover) { a:hover { background:var(--accent-soft); } }
  .sheet { overflow:auto; overscroll-behavior:contain; border:1px solid var(--line); border-radius:6px; scroll-padding:42px 0 0 46px; }
  table { border-spacing:0; }
  th, td { padding:0; border-right:1px solid var(--line); border-bottom:1px solid var(--line); }
  th { position:sticky; z-index:1; font-size:14px; background:var(--subtle); color:var(--muted); height:40px; }
  thead th { top:0; }
  tbody th, .origin { left:0; min-width:44px; }
  .origin { z-index:2; color:var(--accent); }
  th.active { color:var(--surface); background:var(--accent); }
  .excluded { background:var(--line); }
  .cell { display:flex; align-items:center; width:166px; height:50px; }
  .cell:focus-within { outline:2px solid var(--accent); outline-offset:-2px; }
  .cell input { border:none; min-width:0; width:100%; background:transparent; outline:none; padding:8px 0 8px 10px; }
  .cell button { flex:none; width:44px; height:44px; padding:4px; display:grid; place-items:center; border:0; background:transparent; color:var(--muted); }
  .cell button:focus-visible { outline-offset:-4px; }
  @media (hover:hover) { .cell button:hover { background:var(--accent-soft); color:var(--accent); } }
  dialog { border:none; border-radius:8px; padding:16px; color:var(--ink); max-width:calc(100vw - 16px); }
  dialog::backdrop { background:#17261b55; }
  .preview { width:min(72vw,420px); max-width:100%; height:50dvh; margin:auto; }
  footer { justify-content:space-between; margin-top:16px; gap:6px; }
  .remove, p { color:var(--error); }
  @media(max-width:767px) {
    section { padding:max(12px,env(safe-area-inset-top)) 0 env(safe-area-inset-bottom); gap:10px; }
    header { margin:0 12px 0 60px; gap:12px; }
    label { gap:8px; font-size:13px; }
    .quiet { padding:8px 12px; }
    .sheet { border-radius:0; border-inline:none; }
    .cell { width:154px; }
  }
</style>

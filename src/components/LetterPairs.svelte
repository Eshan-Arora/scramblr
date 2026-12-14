<script lang="ts">
  import { liveQuery } from 'dexie';
  import type { Settings } from '../lib/settings';
  import { byKind, change, imageKeys, write } from '../lib/storage';
  import { cornerGrid, emptyPair, nextPair, review, type Pair } from '../lib/letter-pairs';
  import PairEditor from './PairEditor.svelte';
  import PairImage from './PairImage.svelte';

  let { owner, settings, editing, blocked }: {
    owner: string; settings: Settings; editing: boolean; blocked: boolean;
  } = $props();
  const filterKey = $derived(owner + '.hideInvalidPairs');
  let hide = $state(true);
  let words = $state.raw(new Map<string, Pair>());
  let images = $state.raw(new Set<string>());
  let current = $state('');
  let revealed = $state(false);
  let busy = $state(false);
  let error = $state('');
  const grid = $derived(cornerGrid(settings, hide));
  const deck = $derived.by(() => {
    const result = new Map<string, Pair>();
    for (const key of grid.pairs) {
      const card = words.get(key);
      if (card?.word || images.has(key)) result.set(key, card ?? emptyPair);
    }
    return result;
  });

  $effect(() => {
    const user = owner;
    hide = localStorage.getItem(filterKey) !== 'false';
    const sub = liveQuery(async () => ({
      rows: await byKind(user, 'pair').toArray(), keys: await imageKeys(user)
    })).subscribe({
      next({ rows, keys }) {
        words = new Map(rows.map(row => [row.entity, row.body as Pair]));
        images = new Set(keys);
      },
      error() { error = 'Couldn’t load letter pairs.'; }
    });
    return () => sub.unsubscribe();
  });

  $effect(() => {
    if (editing || !deck.has(current)) {
      current = editing ? '' : nextPair(deck);
      revealed = false;
    }
  });

  function filter(value: boolean) {
    hide = value;
    localStorage.setItem(filterKey, String(value));
  }

  async function save(key: string, patch: Partial<Pair>) {
    const initial = { ...emptyPair, ...patch };
    await write(owner, change('pair', key, 'create', initial), change('pair', key, 'edit', patch));
  }

  async function rate(good: boolean) {
    const pair = deck.get(current);
    if (!pair || busy || !revealed || blocked) return;
    busy = true;
    error = '';
    try {
      const key = current;
      const progress = review(pair.level, good);
      await save(key, progress);
      current = nextPair(deck, key);
      revealed = false;
    } catch {
      error = 'Couldn’t save review.';
    } finally {
      busy = false;
    }
  }

  function keydown(e: KeyboardEvent) {
    if (blocked || editing || !current || e.altKey || e.metaKey || e.ctrlKey || e.isComposing) return;
    if (e.target instanceof Element && e.target.closest('nav, a, input, [role=dialog], .menu-toggle, .drawer-close')) return;
    if (e.code === 'Space' && e.target instanceof Element && e.target.closest('.actions')) return;
    const key = e.key.toLowerCase();
    if (e.code === 'Space' || (revealed && ['arrowright', 'arrowleft', 'a', 'g'].includes(key))) {
      e.preventDefault();
      if (e.repeat || busy) return;
      if (!revealed) revealed = true;
      else void rate(key !== 'arrowleft' && key !== 'a');
    }
  }
</script>
<svelte:window onkeydown={keydown} />
{#if editing}
  <PairEditor {owner} {grid} {hide} {filter} {words} {images} {blocked}
    save={(key, word) => save(key, { ...emptyPair, word })} />
{:else}
  <section class="practice" aria-label="Letter Pairs">
    {#if current && deck.has(current)}
      <header><h1>Letter Pairs</h1><a href="#letter-pairs/edit" class="quiet">Edit letter pairs</a></header>
      <div class="stage">
        <button class="card" aria-label={revealed ? 'Show pair' : 'Reveal answer'}
          onclick={() => { if (!busy) revealed = !revealed; }}>
          <span aria-live="polite" class="face">
            {#if revealed}
              {#if images.has(current)}
                <span class="image"><PairImage {owner} pair={current} /></span>
              {/if}
              {#if words.get(current)?.word}<span class="word">{words.get(current)?.word}</span>{/if}
            {:else}
              <span class="letters">{current}</span>
            {/if}
          </span>
        </button>
        <div class="actions">
          {#if revealed}
            <button class="quiet again" aria-keyshortcuts="a ArrowLeft" data-key="A" disabled={busy} onclick={() => rate(false)}>Again</button>
            <button class="quiet primary" aria-keyshortcuts="g ArrowRight" data-key="G" disabled={busy} onclick={() => rate(true)}>Good</button>
          {/if}
        </div>
      </div>
    {:else}
      <a href="#letter-pairs/edit" class="quiet primary empty">Edit letter pairs</a>
    {/if}
  </section>
{/if}
{#if error}<p role="alert">{error}</p>{/if}

<style>
  .practice { display:flex; flex-direction:column; max-width:850px; height:100dvh; margin:auto; padding:72px 24px max(18px,env(safe-area-inset-bottom)); }
  header { display:flex; align-items:center; justify-content:space-between; }
  h1 { font-size:18px; margin:0; }
  a { display:grid; place-items:center; color:var(--accent); text-decoration:none; }
  .stage { flex:1; min-height:0; display:flex; flex-direction:column; justify-content:center; gap:20px; width:min(100%,620px); margin:auto; padding:16px 0; }
  .card { display:block; width:100%; height:min(48dvh,390px); min-height:100px; overflow:hidden; padding:clamp(14px,4vmin,32px); border-radius:10px; background:var(--surface); border:1px solid var(--line); box-shadow:0 3px 14px #17261b08; user-select:none; -webkit-tap-highlight-color:transparent; }
  .face { display:flex; flex-direction:column; justify-content:center; align-items:center; width:100%; height:100%; gap:12px; }
  .letters { font-size:min(30vw,22dvh,136px); font-weight:700; letter-spacing:.04em; padding-left:.04em; }
  .image { display:contents; }
  .image :global(img) { width:auto; height:auto; max-width:100%; max-height:100%; }
  .word { font-size:clamp(24px,6vmin,42px); line-height:1.1; font-weight:700; color:var(--accent); max-width:100%; overflow-wrap:anywhere; overflow:auto; }
  .image + .word { flex:none; font-size:clamp(18px,4vmin,28px); max-height:45%; }
  .actions { display:flex; gap:12px; height:48px; flex:none; width:min(100%,360px); margin:0 auto; }
  .actions button { position:relative; flex:1; font-size:16px; }
  @media (hover:hover) {
    .actions button:is(:hover,:focus-visible)::after {
      content:attr(data-key); position:absolute; bottom:calc(100% + 5px); left:50%; transform:translateX(-50%);
      font:12px var(--font); color:var(--surface); background:var(--ink); padding:4px 7px; border-radius:4px; pointer-events:none;
    }
  }
  .primary { background:var(--accent); color:var(--surface); border-color:var(--accent); }
  .primary:hover { background:#113c2d; }
  .empty { margin:auto; }
  p { position:fixed; bottom:8px; color:var(--error); background:var(--surface); }
  @media(max-width:767px), (max-height:550px) {
    .practice { padding:max(12px,env(safe-area-inset-top)) 16px max(12px,env(safe-area-inset-bottom)); }
    header { justify-content:flex-end; }
    h1 { display:none; }
    .stage { padding-bottom:0; gap:14px; }
    .card { height:min(52dvh,380px); }
  }
</style>

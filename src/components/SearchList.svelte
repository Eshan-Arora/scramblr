<script lang="ts" generics="T extends { label: string }">
  import { onMount, type Snippet } from 'svelte';
  import { mobileControls } from '../lib/mobile';
  import { fuzzySearch } from '../lib/search';
  let { options, icon, selected, keyOf, textOf = option => option.label, normalize = value => value,
    label, initialFocus, initialQuery = '', onchoose, onescape }: {
    options: T[]; icon?: Snippet<[T]>; selected: string; keyOf: (option: T) => string; textOf?: (option: T) => string;
    normalize?: (value: string) => string; label: string; initialFocus?: string; initialQuery?: string;
    onchoose: (option: T) => void; onescape?: () => void;
  } = $props();
  const id = $props.id();
  let query = $state('');
  let index = $state(0);
  let input = $state<HTMLInputElement>();
  let list: HTMLDivElement;
  const results = $derived(fuzzySearch(options, mobileControls.current ? '' : normalize(query), textOf));
  function reveal() {
    const option = list.children[index];
    if (!option) return;
    const bounds = list.getBoundingClientRect();
    const row = option.getBoundingClientRect();
    if (row.top < bounds.top) list.scrollTop += row.top - bounds.top;
    else if (row.bottom > bounds.bottom) list.scrollTop += row.bottom - bounds.bottom;
  }
  onMount(() => {
    query = mobileControls.current ? '' : initialQuery;
    index = query ? 0 : Math.max(0, options.findIndex(option => keyOf(option) === (initialFocus ?? selected)));
    (mobileControls.current ? list : input)?.focus({ preventScroll: true }); reveal();
  });
  function keydown(e: KeyboardEvent) {
    if (e.isComposing) return;
    if (e.key === 'Escape' && onescape) { e.preventDefault(); onescape(); }
    if (e.key === 'Enter') { e.preventDefault(); if (results[index]) onchoose(results[index]); }
    if (results.length && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
      e.preventDefault(); index = (index + (e.key === 'ArrowUp' ? -1 : 1) + results.length) % results.length; reveal();
    }
  }
</script>
{#if !mobileControls.current}
<input bind:this={input} bind:value={query} oninput={() => index = 0} onkeydown={keydown} aria-label={label} role="combobox" aria-expanded="true" aria-autocomplete="list" aria-controls={id} aria-activedescendant={results[index] ? id + '-' + index : undefined} autocomplete="off" />
{/if}
<div class="results" bind:this={list} tabindex={mobileControls.current ? 0 : undefined}
  aria-activedescendant={mobileControls.current && results[index] ? id + '-' + index : undefined}
  onkeydown={e => { if (e.target === list) keydown(e); }} role="listbox" aria-label={label} {id}>
  {#each results as option, i (keyOf(option))}
    <button type="button" role="option" id={id + '-' + i} tabindex="-1" aria-selected={selected === keyOf(option)} class:highlight={i === index} onclick={() => onchoose(option)}><span class="label">{@render icon?.(option)}{option.label}</span>{#if selected === keyOf(option)}<span aria-hidden="true">✓</span>{/if}</button>
  {/each}
</div>
{#if !results.length}<p role="status">No matches</p>{/if}
<style>
  .label { display:inline-flex; align-items:center; gap:8px; }
  input,button { width:100%; }
  .results { margin-top:4px; max-height:var(--list-height); overflow:auto; overscroll-behavior:contain; }
  button { display:flex; align-items:center; justify-content:space-between; gap:10px; padding:8px 12px; background:var(--surface); border:0; border-radius:5px; }
  @media (hover:hover) { button:hover { background:var(--accent-soft); color:var(--accent); } }
  .highlight { background:var(--accent-soft); color:var(--accent); }
  p { color:var(--muted); font-size:14px; }
  @media (min-width:768px) and (pointer:fine) { button { min-height:32px; padding-block:5px; } }
</style>

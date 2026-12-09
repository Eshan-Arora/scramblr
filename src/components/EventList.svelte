<script lang="ts">
  import { events, pieceOrbit } from '../lib/events';
  import EventIcon from './EventIcon.svelte';
  import SearchList from './SearchList.svelte';

  type Event = typeof events[number];
  let { options, selected, onchoose, onescape }: {
    options: Event[]; selected: string; onchoose: (option: Event) => void; onescape: () => void;
  } = $props();

  const other = { id: 'other', label: 'Other', search: 'other' };
  let inOther = $state(false);
  let returned = $state(false);
  const visible = $derived(inOther ? options.filter(e => pieceOrbit(e.id)) : [...options.filter(e => !pieceOrbit(e.id)), other]);

  function back() { inOther = false; returned = true; }
</script>

{#if inOther}<button type="button" class="back" onclick={back}>← All events</button>{/if}
{#key inOther}
  <SearchList options={visible} selected={!inOther && pieceOrbit(selected) ? other.id : selected}
    initialFocus={!inOther && returned ? other.id : undefined}
    keyOf={option => option.id} textOf={option => option.search} normalize={query => query.replaceAll('×', 'x')}
    label={inOther ? 'Search other events' : 'Search events'} onescape={() => inOther ? back() : onescape()}
    onchoose={option => { if (option.id === other.id) inOther = true; else onchoose(option); }}>
    {#snippet icon(option)}
      {#if option.id === other.id}<span aria-hidden="true">›</span>{:else}<EventIcon id={option.id} />{/if}
    {/snippet}
  </SearchList>
{/key}

<style>
  .back { background:transparent; border:0; padding:8px 12px; color:var(--muted); }
</style>

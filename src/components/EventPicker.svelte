<script lang="ts">
  import EventIcon from './EventIcon.svelte';
  import SearchList from './SearchList.svelte';
  import { events } from '../lib/events';
  import { isEditing } from '../lib/shortcuts';
  let { event, inline = false, options = events, active, disabled = false, open = $bindable(false), select }: {
    event: typeof events[number]; inline?: boolean; options?: typeof events; active: boolean; disabled?: boolean; open?: boolean; select: (event: typeof events[number]) => void;
  } = $props();
  let trigger: HTMLButtonElement;
  $effect(() => { if (!active || disabled) open = false; });
  function close() { open = false; trigger.closest('main')?.focus({ preventScroll: true }); }
  function choose(option: typeof event) { select(option); close(); }
  function shortcut(e: KeyboardEvent) {
    if (active && !disabled && !open && !isEditing(e.target) && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey && e.key === 'e') {
      e.preventDefault(); open = true;
    }
  }
</script>
<svelte:window onkeydown={shortcut} />
{#if open}<button tabindex="-1" class="backdrop" aria-label="Close event picker" onclick={close}></button>{/if}
<div class="picker" class:inline onfocusout={e => { if (open && e.relatedTarget && !e.currentTarget.contains(e.relatedTarget as Node)) open = false; }}>
  <button class="trigger" bind:this={trigger} {disabled} aria-label={'Scramble event: ' + event.label} aria-expanded={open} aria-haspopup="listbox" aria-keyshortcuts="E" onclick={() => open ? close() : (open = true)}>
    <EventIcon id={event.id} />{event.label} <kbd>E</kbd>
  </button>
  {#if open}
    <div class="menu">
      <SearchList {options} selected={event.id} keyOf={option => option.id} textOf={option => option.search}
        normalize={query => query.replaceAll('×', 'x')} label="Search events" onchoose={choose} onescape={close}>
        {#snippet icon(option)}<EventIcon id={option.id} />{/snippet}
      </SearchList>
    </div>
  {/if}
</div>
<style>
  .picker { position:absolute; top:max(12px,env(safe-area-inset-top)); right:16px; z-index:5; }
  .picker.inline { position:relative; top:auto; right:auto; flex-shrink:0; }
  .trigger { display:flex; align-items:center; gap:10px; padding:8px 12px; background:var(--surface); border:0; border-radius:5px; }
  .trigger { border:1px solid var(--line); } kbd { font:inherit; font-size:12px; color:var(--muted); border:1px solid var(--line); border-radius:3px; padding:1px 4px; }
  .backdrop { position:fixed; inset:0; z-index:4; background:transparent; border:0; }
  .menu { position:absolute; right:0; margin-top:6px; --list-height:calc(100dvh - max(12px,env(safe-area-inset-top)) - 128px); width:min(260px,calc(100vw - 32px)); padding:6px; border:1px solid var(--line); border-radius:6px; background:var(--surface); box-shadow:0 6px 20px #17261b12; }
  .inline .menu { position:fixed; inset:auto auto auto 12px; margin-top:6px; --list-height:min(55dvh,580px); }
  @media (pointer:coarse) { kbd { display:none; } }
</style>

<script lang="ts">
  import { Popover } from 'bits-ui';
  import { command } from '../lib/shortcuts';
  import SearchList from './SearchList.svelte';
  let { value, options, label, id, shortcut, compactMobile = false, open = $bindable(false), onchange, onclose }: {
    value: string; options: { value: string; label: string }[]; label: string; id?: string;
    shortcut?: string; compactMobile?: boolean; open?: boolean; onchange: (value: string) => void; onclose?: () => void;
  } = $props();
  let trigger = $state<HTMLButtonElement | null>(null);
  let initialQuery = $state('');
  export function openMenu() { if (!open) trigger?.click(); }
  function triggerKey(e: KeyboardEvent) {
    if (open || e.ctrlKey || e.altKey || e.metaKey || e.isComposing) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || (e.key.length === 1 && e.key !== ' ')) {
      e.preventDefault(); initialQuery = e.key.length === 1 ? e.key : ''; open = true;
    }
  }
</script>
<Popover.Root bind:open onOpenChangeComplete={isOpen => { if (!isOpen) onclose?.(); }}>
  <Popover.Trigger onkeydown={triggerKey} onclick={() => initialQuery = ''} {id} bind:ref={trigger} class={compactMobile ? 'app-select compact-mobile' : 'app-select'} aria-label={label} aria-keyshortcuts={shortcut ? 'Shift+P' : undefined}>
    <span class="select-value">{options.find(option => option.value === value)?.label}</span>
    <span class="select-accessory">{#if shortcut}<kbd>{shortcut}</kbd>{/if}<svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true"><path d="m3 4.5 3 3 3-3" stroke="currentColor" stroke-width="1.3" /></svg></span>
    {#if compactMobile}<svg class="mobile-more" width="20" height="20" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><circle cx="4" cy="10" r="1.6"/><circle cx="10" cy="10" r="1.6"/><circle cx="16" cy="10" r="1.6"/></svg>{/if}
  </Popover.Trigger>
  <Popover.Portal>
    <Popover.Content class="app-select-menu" sideOffset={6} align="end" aria-label={label}
      onkeydown={e => { if (command(e)) open = false; }}
      onOpenAutoFocus={e => e.preventDefault()}>
      <SearchList {options} selected={value} keyOf={option => option.value} {label} {initialQuery}
        onchoose={option => { onchange(option.value); open = false; }} />
    </Popover.Content>
  </Popover.Portal>
</Popover.Root>
<style>
  :global(.app-select) { width:100%; display:flex; align-items:center; justify-content:space-between; gap:16px; padding:10px 12px; border:1px solid var(--line); border-radius:5px; background:var(--surface); font-size:16px; text-align:left; }
  @media (hover:hover) { :global(.app-select:hover) { border-color:var(--accent); } }
  :global(.app-select[data-state="open"]) { border-color:var(--accent); }
  .select-accessory { display:flex; align-items:center; gap:10px; color:var(--muted); }
  kbd { font:11px var(--font); white-space:nowrap; }
  :global(.app-select-menu) { z-index:40; --list-height:calc(var(--bits-popover-content-available-height) - 64px); width:max(160px,var(--bits-popover-anchor-width)); padding:4px; border:1px solid var(--line); border-radius:6px; background:var(--surface); color:var(--ink); box-shadow:0 6px 20px #17261b12; outline:none; }
  .mobile-more { display:none; }
  @media (max-width:767px) {
    kbd { display:none; }
    :global(.compact-mobile.app-select) { width:44px; height:44px; justify-content:center; padding:0; border-color:transparent; }
    :global(.compact-mobile) .select-value, :global(.compact-mobile) .select-accessory { display:none; }
    .mobile-more { display:block; }
  }
</style>

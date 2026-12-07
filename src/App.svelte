<script lang="ts">
  import { onMount, tick } from 'svelte';
  import { Dialog } from 'bits-ui';
  import Navigation from './components/Navigation.svelte';
  import QuickSwitcher from './components/QuickSwitcher.svelte';
  import { pages, type Page } from './lib/navigation';
  import Scramble from './components/Scramble.svelte';
  import { startScrambleCache } from './scrambles';
  import { Sessions } from './lib/sessions.svelte';
  import { ScrambleHistory } from './lib/scramble-history.svelte';
  import Trainer from './components/Trainer.svelte';
  import Timer from './components/Timer.svelte';
  import SettingsPage from './components/Settings.svelte';
  import { defaults, readSettings, saveSettings, type Settings } from './lib/settings';
  import { command } from './lib/shortcuts';
  function currentPage(): Page {
    const id = location.hash.slice(1);
    if (id === 'blind') return 'positions';
    return pages.find(page => page.id === id)?.id ?? 'time';
  }
  let page = $state<Page>(currentPage());
  // Keep the timer's prepared scramble and history when navigating away.
  let timerData: { sessions: Sessions; scrambles: ScrambleHistory } | undefined;
  function getTimerData() {
    if (!timerData) {
      const sessions = new Sessions();
      timerData = { sessions, scrambles: new ScrambleHistory('timer', sessions.event) };
    }
    return timerData;
  }
  let settingsReturnPage: Page = 'time';
  function setPage(next: Page) {
    if (next === 'settings' && page !== 'settings') settingsReturnPage = page;
    page = next;
  }
  let sidebar = $state(false);
  let timeMenu = $state(false);
  let switcher = $state(false);
  let main: HTMLElement;
  function focusPage() { (main.querySelector<HTMLElement>('[data-trainer-input]') ?? main).focus({ preventScroll: true }); }
  async function toggleSidebar() {
    if (page === 'time' && !mobile) {
      timeMenu = !timeMenu;
      if (!timeMenu) { await tick(); focusPage(); }
      return;
    }
    sidebar = !sidebar; await tick(); if (!mobile || !sidebar) focusPage(); }
  async function closeSwitcher() { switcher = false; await tick(); focusPage(); }
  let mobile = $state(false);
  let modifier = $state('Ctrl+');
  let settings = $state<Settings>({ ...defaults });
  let storageFailed = $state(false);
  function update(s: Settings) { settings = s; storageFailed = !saveSettings(s); }
  function navigate(next: Page, keyboard = false) { if (next === 'time') timeMenu = keyboard && !mobile;
    else if (keyboard && page === 'time') sidebar = true;
    setPage(next);
    if (keyboard) tick().then(() => document.querySelector<HTMLElement>('nav [aria-current="page"]')?.focus());
    window.location.hash = next === 'time' ? '' : next; if (mobile && !keyboard) sidebar = false; }
  function keydown(e: KeyboardEvent) {
    if (e.key === 'Escape' && page === 'settings' && !switcher && !(mobile && sidebar)
      && !e.defaultPrevented && !e.isComposing && !e.repeat
      && !(e.target instanceof Element && e.target.closest('[role="dialog"],dialog,[data-popover-content]'))) {
      e.preventDefault();
      navigate(settingsReturnPage);
      void tick().then(focusPage);
      return;
    }
    const action = command(e);
    if (!action) return;
    e.preventDefault();
    if (action === 'switcher') { if (switcher) void closeSwitcher(); else switcher = true; }
    else if (!switcher && action === 'sidebar') void toggleSidebar();
    else if (!switcher) navigate('settings');
  }
  onMount(() => {
    const stopCache = startScrambleCache();
    settings = readSettings(); modifier = /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘' : 'Ctrl+';
    const media = matchMedia('(max-width: 767px)');
    const resize = () => { mobile = media.matches; sidebar = !mobile; };
    const route = () => setPage(currentPage());
    resize(); route(); media.addEventListener('change', resize); window.addEventListener('hashchange', route);
    return () => { stopCache(); timerData?.scrambles.dispose(); media.removeEventListener('change', resize); window.removeEventListener('hashchange', route); };
  });
</script>
<svelte:window onkeydown={keydown} />
{#snippet menuIcon()}<svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M3 5h14M3 10h14M3 15h14" stroke="currentColor" stroke-width="1.5" /></svg>{/snippet}
{#snippet collapseIcon()}<svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M16 10H4m6-6-6 6 6 6" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" /></svg>{/snippet}
{#if mobile}
  <Dialog.Root bind:open={sidebar}>
    <Dialog.Trigger class={page === 'time' ? 'menu-toggle time-toggle' : 'menu-toggle'} aria-label="Open sidebar">{@render menuIcon()}</Dialog.Trigger>
    <Dialog.Portal><Dialog.Overlay class="drawer-overlay" /><Dialog.Content class="drawer" onEscapeKeydown={e => e.preventDefault()}><Dialog.Title class="sr-only">Navigation</Dialog.Title><Dialog.Description class="sr-only">Choose a page</Dialog.Description><Navigation current={page} {navigate} {modifier} leave={focusPage} /><Dialog.Close class="drawer-close" aria-label="Close sidebar">{@render collapseIcon()}</Dialog.Close></Dialog.Content></Dialog.Portal>
  </Dialog.Root>
{:else if page !== 'time'}
  {#if sidebar}
    <aside><button class="drawer-close" aria-label="Close sidebar" aria-expanded="true" title={`${modifier}B`} onclick={toggleSidebar}>{@render collapseIcon()}</button><Navigation current={page} {navigate} {modifier} leave={focusPage} /></aside>
  {:else}
    <button class="menu-toggle" aria-label="Open sidebar" aria-expanded="false" title={`${modifier}B`} onclick={toggleSidebar}>{@render menuIcon()}</button>
  {/if}
{/if}
<main bind:this={main} tabindex="-1" class:with-sidebar={page !== 'time' && sidebar && !mobile}>
  <div hidden={page !== 'scramble'}><Scramble active={page === 'scramble' && !(mobile && sidebar) && !switcher} /></div>
  {#if page === 'time'}
    <Timer {...getTimerData()} {settings} active={!switcher && !(mobile && sidebar)} menuOpen={!mobile && timeMenu} {toggleSidebar} {modifier}>
      {#snippet navigation()}<Navigation embedded current={page} {navigate} {modifier} leave={focusPage} />{/snippet}
    </Timer>
  {/if}
  {#if page === 'settings'}<SettingsPage {settings} {update} />{/if}
  {#if (page === 'positions' || page === 'colors')}
    <Trainer {settings} {update} exercise={page === 'colors' ? 'colors' : 'positions'} blocked={(mobile && sidebar) || switcher} />
  {/if}
  {#if storageFailed}<p class="storage-error" role="status">Settings work for this visit, but couldn’t be saved.</p>{/if}
</main>
{#if switcher}<QuickSwitcher {navigate} close={closeSwitcher} />{/if}
<style>
  aside { position:fixed; inset:0 auto 0 0; width:var(--sidebar-width); background:var(--surface); border-right:1px solid var(--line); }
  main { min-width:0; min-height:100svh; } main.with-sidebar { margin-left:var(--sidebar-width); }
  .storage-error { padding:12px 24px; font-size:13px; color:var(--error); }
</style>

<script lang="ts">
  import { onMount, tick, untrack } from 'svelte';
  import { Dialog } from 'bits-ui';
  import Account from './components/Account.svelte';
  import { account, initialize, dismissBanner } from './lib/account.svelte';
  import { liveQuery } from 'dexie';
  import { change, guest, preferences, write } from './lib/storage';
  import Navigation from './components/Navigation.svelte';
  import QuickSwitcher from './components/QuickSwitcher.svelte';
  import { availablePages, pages, type Page } from './lib/navigation';
  import Scramble from './components/Scramble.svelte';
  import { startScrambleCache } from './scrambles';
  import { Sessions } from './lib/sessions.svelte';
  import { ScrambleHistory } from './lib/scramble-history.svelte';
  import LetterPairs from './components/LetterPairs.svelte';
  const loadThreeStyle = () => import('./components/ThreeStyle.svelte');
  import Trainer from './components/Trainer.svelte';
  import Timer from './components/Timer.svelte';
  import SettingsPage from './components/Settings.svelte';
  import { defaults, type Settings } from './lib/settings';
  import { command } from './lib/shortcuts';
  function currentPage(): Page {
    const id = location.hash.slice(1);
    if (id === 'letter-pairs/edit') return 'letter-pairs';
    if (id === 'blind') return 'positions';
    return pages.find(page => page.id === id)?.id ?? 'time';
  }
  let editingPairs = $state(location.hash === '#letter-pairs/edit');
  let page = $state<Page>(currentPage());
  // Keep the timer's prepared scramble and history when navigating away.
  let timerData = $state.raw<{ owner: string; sessions: Sessions; scrambles: ScrambleHistory }>();
  $effect(() => {
    if (!account.ready) return;
    const owner = account.owner;
    const data = untrack(() => {
      const sessions = new Sessions();
      return { owner, sessions, scrambles: new ScrambleHistory('timer', sessions.event) };
    });
    timerData = data;
    return () => data.scrambles.dispose();
  });
  let settingsReturnPage: Page = 'time';
  function setPage(next: Page) {
    if (next === 'settings' && page !== 'settings') settingsReturnPage = page;
    page = next;
  }
  let promptSignIn = $state(false);
  let sidebar = $state(false);
  let timeMenu = $state(false);
  let switcher = $state(false);
  let mobile = $state(false);
  const blocked = $derived((mobile && sidebar) || switcher || account.dialog);
  let main: HTMLElement;
  function dismissDrawer() {
    if (mobile) sidebar = false;
  }
  function openAccount() {
    dismissDrawer();
    account.dialog = true;
  }
  function focusPage() { (main.querySelector<HTMLElement>('[data-trainer-input], [data-time-input]') ?? main).focus({ preventScroll: true }); }
  async function toggleSidebar() {
    if (page === 'time' && !mobile) {
      timeMenu = !timeMenu;
      if (!timeMenu) { await tick(); focusPage(); }
      return;
    }
    sidebar = !sidebar; await tick(); if (!mobile || !sidebar) focusPage(); }
  async function closeSwitcher() { switcher = false; await tick(); focusPage(); }
  let modifier = $state('Ctrl+');
  let settings = $state<Settings>({ ...defaults });
  let settingsOwner = $state('');
  const threeStyle = $derived(account.ready && settingsOwner === account.owner && settings.threeStyle);
  const visiblePages = $derived(availablePages(threeStyle));
  $effect(() => {
    if (page === 'three-style' && account.ready && settingsOwner === account.owner && !threeStyle) {
      history.replaceState(history.state, '', '#settings');
      settingsReturnPage = 'time';
      page = 'settings';
    }
  });
  let storageFailed = $state(false);
  function update(s: Settings) {
    const fields: Partial<Settings> = Object.fromEntries(Object.entries(s).filter(([key,value])=>
      JSON.stringify(value)!==JSON.stringify(settings[key as keyof Settings])));
    if ('top' in fields || 'front' in fields) Object.assign(fields,{top:s.top,front:s.front});
    if ('letterScheme' in fields || 'customScheme' in fields) Object.assign(fields,{letterScheme:s.letterScheme,customScheme:s.customScheme});
    settings=s;
    void write(account.owner,change('settings','preferences','create',s),change('settings','preferences','edit',fields)).catch(()=>storageFailed=true);
  }
  $effect(()=>{
    const owner=account.owner;
    if(!account.ready)return;
    const sub=liveQuery(()=>preferences(owner)).subscribe(s=>{settings=s;settingsOwner=owner;});
    return ()=>sub.unsubscribe();
  });
  function navigate(next: Page, keyboard = false) { if (next === 'time') timeMenu = keyboard && !mobile;
    else if (keyboard && page === 'time') sidebar = true;
    setPage(next);
    if (next === 'three-style' && !keyboard) void tick().then(focusPage);
    if (keyboard) tick().then(() => document.querySelector<HTMLElement>('nav [aria-current="page"]')?.focus());
    window.location.hash = next === 'time' ? '' : next;
    if (!keyboard) dismissDrawer();
  }
  function keydown(e: KeyboardEvent) {
    if(account.dialog)return;
    if (e.key === 'Escape' && page === 'settings' && !switcher && !(mobile && sidebar)
      && !e.defaultPrevented && !e.isComposing && !e.repeat
      && !(e.target instanceof Element && e.target.closest('[role="dialog"],dialog,[data-popover-content]'))) {
      e.preventDefault();
      navigate(settingsReturnPage === 'three-style' && !threeStyle ? 'time' : settingsReturnPage);
      void tick().then(focusPage);
      return;
    }
    const action = command(e);
    if (!action) return;
    e.preventDefault();
    if (action === 'switcher') {
      if (switcher) void closeSwitcher();
      else {
        dismissDrawer();
        switcher = true;
      }
    } else if (!switcher && action === 'sidebar') {
      if (!mobile || !document.querySelector('dialog:modal')) void toggleSidebar();
    } else if (!switcher) navigate('settings');
  }
  onMount(() => {
    // Shortcuts and Escape can make the browser draw a keyboard ring on
    // whatever control a dialog automatically focuses or restores.
    const root = document.documentElement;
    const quietFocus = () => root.removeAttribute('data-keyboard-nav');
    function trackNavigation(e: KeyboardEvent) {
      if (e.key === 'Tab' || (e.target instanceof Element && e.target.closest('nav, [role=menu], input[type=radio]')
        && ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key))) {
        root.setAttribute('data-keyboard-nav', '');
      } else if (e.key === 'Escape' || (e.key.length === 1 && e.key !== ' ')) {
        quietFocus();
      }
    }
    window.addEventListener('keydown', trackNavigation, true);
    window.addEventListener('pointerdown', quietFocus, true);
    return () => {
      window.removeEventListener('keydown', trackNavigation, true);
      window.removeEventListener('pointerdown', quietFocus, true);
      quietFocus();
    };
  });
  onMount(() => {
    const stopCache = startScrambleCache();
    void initialize().catch(()=>account.error='Couldn’t open saved data on this device. Reload to try again.');
    const params=new URLSearchParams(location.search);
    account.dialog=params.has('token')||params.has('error');
    modifier = /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘' : 'Ctrl+';
    const media = matchMedia('(max-width: 767px)');
    const resize = () => { mobile = media.matches; sidebar = !mobile; };
    const route = () => { editingPairs = location.hash === '#letter-pairs/edit'; setPage(currentPage()); };
    resize(); route(); media.addEventListener('change', resize); window.addEventListener('hashchange', route);
    return () => { stopCache(); media.removeEventListener('change', resize); window.removeEventListener('hashchange', route); };
  });
</script>
<svelte:window onkeydown={keydown} />
{#snippet menuIcon()}<svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M3 5h14M3 10h14M3 15h14" stroke="currentColor" stroke-width="1.5" /></svg>{/snippet}
{#snippet collapseIcon()}<svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M16 10H4m6-6-6 6 6 6" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" /></svg>{/snippet}
{#snippet mobileTrigger()}<Dialog.Trigger class={page === 'time' ? 'menu-toggle time-toggle' : 'menu-toggle'} aria-label="Open sidebar">{@render menuIcon()}</Dialog.Trigger>{/snippet}
{#if mobile}
  <Dialog.Root bind:open={sidebar}>
    {#if page === 'settings'}
      <header class="settings-bar">{@render mobileTrigger()}<strong>scramblr</strong></header>
    {:else}{@render mobileTrigger()}{/if}
    <Dialog.Portal>
      <Dialog.Overlay class="drawer-overlay" />
      <Dialog.Content class="drawer">
        <Dialog.Title class="sr-only">Navigation</Dialog.Title>
        <Dialog.Description class="sr-only">Choose a page</Dialog.Description>
        <Navigation pages={visiblePages} current={page} {navigate} {modifier} {openAccount} leave={dismissDrawer} />
        <Dialog.Close class="drawer-close" aria-label="Close sidebar">{@render collapseIcon()}</Dialog.Close>
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>
{:else if page !== 'time'}
  {#if sidebar}
    <aside><button class="drawer-close" aria-label="Close sidebar" aria-expanded="true" title={`${modifier}B`} onclick={toggleSidebar}>{@render collapseIcon()}</button><Navigation pages={visiblePages} current={page} {navigate} {modifier} {openAccount} leave={focusPage} /></aside>
  {:else}
    <button class="menu-toggle" aria-label="Open sidebar" aria-expanded="false" title={`${modifier}B`} onclick={toggleSidebar}>{@render menuIcon()}</button>
  {/if}
{/if}
<main bind:this={main} tabindex="-1" class:with-sidebar={page !== 'time' && sidebar && !mobile}>
  <div hidden={page !== 'scramble'}><Scramble active={page === 'scramble' && !blocked} /></div>
  {#if page === 'time' && timerData?.owner === account.owner && timerData}
    {#key account.owner}<Timer {...timerData} {settings} active={!blocked} menuOpen={!mobile && timeMenu} {toggleSidebar} {modifier}>
      {#snippet navigation()}<Navigation pages={visiblePages} embedded current={page} {navigate} {modifier} {openAccount} leave={focusPage} />{/snippet}
    </Timer>{/key}
  {/if}
  {#if page === 'settings' && account.ready && settingsOwner===account.owner}<SettingsPage {settings} {update} />{/if}
  {#if (page === 'positions' || page === 'colors')}
    <Trainer {settings} {update} exercise={page === 'colors' ? 'colors' : 'positions'} {blocked} />
  {/if}
  {#if page === 'letter-pairs' && account.ready && settingsOwner === account.owner}
    {#key account.owner}
      <LetterPairs owner={account.owner} {settings} editing={editingPairs} {blocked} />
    {/key}
  {/if}
  {#if page === 'three-style' && threeStyle}
    {#await loadThreeStyle() then { default: ThreeStyle }}
      {#key account.owner}
        <ThreeStyle owner={account.owner} {settings} {blocked} />
      {/key}
    {:catch}
      <p role="alert">Couldn’t load 3-Style. Reload to try again.</p>
    {/await}
  {/if}
  {#if storageFailed}<p class="storage-error" role="status">Settings work for this visit, but couldn’t be saved.</p>{/if}
</main>
 {#if account.error}<p role="alert">{account.error}</p>{/if}
 {#if page==='time' && account.owner===guest && account.guestSolve && !account.dismissed}
 <div class="account-banner"><span>Solves are saved on this device. Sign in to back them up and sync across devices.</span><button onclick={openAccount}>Sign in</button><button aria-label="Dismiss sign-in reminder" onclick={dismissBanner}>×</button></div>
 {/if}
 {#if account.owner !== guest && account.needsSignIn && !account.expiryDismissed}
   <div class="expiry-banner">
     <span role="alert"><strong>Your sign-in expired.</strong> Sign in again to sync.</span>
     <button onclick={() => { promptSignIn = true; openAccount(); }}>Sign in again</button>
     <button aria-label="Dismiss sign-in warning" onclick={() => account.expiryDismissed = true}>×</button>
   </div>
 {/if}
 {#if account.dialog}<Account {promptSignIn} onclose={() => promptSignIn = false} />{/if}
{#if switcher}<QuickSwitcher pages={visiblePages} {navigate} close={closeSwitcher} />{/if}
<style>
  .account-banner{position:fixed;bottom:12px;right:12px;max-width:min(460px,calc(100% - 24px));display:flex;align-items:center;gap:10px;padding:8px 12px;background:var(--surface);border:1px solid var(--line);border-radius:8px;font-size:13px;z-index:2}.account-banner button{background:transparent;color:var(--accent);border:0;white-space:nowrap;min-height:40px}
  .expiry-banner { position:fixed; z-index:3; bottom:max(12px,env(safe-area-inset-bottom)); left:50%; transform:translateX(-50%); width:max-content; max-width:calc(100% - 24px); display:flex; gap:12px; align-items:center; padding:8px 12px 8px 16px; border-radius:8px; background:#922d30; color:white; box-shadow:0 3px 15px #0003; font-size:15px; }
  .expiry-banner button { flex:none; min-height:44px; padding:4px; color:inherit; border:none; background:transparent; text-decoration:underline; font:inherit; }
  .expiry-banner button:last-child { width:36px; font-size:22px; text-decoration:none; }
  aside { position:fixed; inset:0 auto 0 0; width:var(--sidebar-width); background:var(--surface); border-right:1px solid var(--line); }
  main { min-width:0; min-height:100svh; } main.with-sidebar { margin-left:var(--sidebar-width); }
  .settings-bar { position:sticky; top:0; z-index:10; display:flex; align-items:center; justify-content:space-between;
    padding:max(12px,env(safe-area-inset-top)) 16px 8px 12px; background:var(--surface); border-bottom:1px solid var(--line); }
  .settings-bar :global(.menu-toggle) { position:static; }
  .settings-bar strong { font-size:20px; letter-spacing:-.7px; }
  .storage-error { padding:12px 24px; font-size:13px; color:var(--error); }
</style>

<script lang="ts">
  import { onMount, tick } from 'svelte';
  import { mobileControls } from '../lib/mobile';
  import EventIcon from './EventIcon.svelte';
  import SearchList from './SearchList.svelte';
  import { timerEvents } from '../lib/events';
  import { fuzzySearch } from '../lib/search';
  import type { Session, Sessions } from '../lib/sessions.svelte';
  let { sessions, choose, close, changeEvent, editCurrentEvent, deleteSession }: { deleteSession: (session: Session) => void; changeEvent: (session: Session, id: string) => void; editCurrentEvent: boolean; sessions: Sessions; choose: (s: Session) => void; close: () => void } = $props();
  const columns = ['Name', 'Event', 'Solves', 'Date'] as const;
  type Column = typeof columns[number];
  let sort = $state<Column>();
  let direction = $state(-1);
  let query = $state('');
  let dialog: HTMLDialogElement;
  let search = $state<HTMLInputElement>();
  let nameInput = $state<HTMLInputElement>();
  let deleting = $state<Session>();
  let confirmation = $state<HTMLDialogElement>();
  async function confirmDelete(session: Session) {
    deleting = session;
    await tick();
    confirmation?.showModal();
  }
  function remove() {
    if (!deleting) return;
    deleteSession(deleting);
    cursor = 0;
    confirmation?.close();
    dialog.focus();
  }
  let creating = $state(false);
  let editingEvent = $state('');
  let actionsFor = $state('');
  let pencil: HTMLButtonElement | undefined;
  function closeRowEditor() {
    editingEvent = '';
    if (pencil?.isConnected) pencil.focus(); else dialog.focus();
  }
  let renaming = $state('');
  let renameInput = $state<HTMLInputElement>();
  let name = $state('');
  let eventId = $state('');
  let eventOpen = $state(false);
  let eventTrigger = $state<HTMLButtonElement>();
  function closeEvents() { eventOpen = false; eventTrigger?.focus(); }
  let cursor = $state(0);
  const collator = new Intl.Collator(undefined, { numeric:true, sensitivity:'base' });
  const counts = $derived(sessions.counts);
  const rows = $derived.by(() => {
    const sorted = sessions.rows.map(session => ({
      session, event:timerEvents.find(e => e.id === session.eventId)!, count:counts.get(session.id) ?? 0
    })).sort((a,b) => {
      if (!sort) return a.session.position - b.session.position;
      const diff = sort === 'Name' ? collator.compare(a.session.name,b.session.name)
        : sort === 'Event' ? timerEvents.indexOf(a.event) - timerEvents.indexOf(b.event)
        : sort === 'Solves' ? a.count - b.count : a.session.used - b.session.used;
      return direction * diff || collator.compare(a.session.name,b.session.name);
    });
    return fuzzySearch(sorted, query.replaceAll('×','x'), row => row.session.name + ' ' + row.event.search);
  });
  function order(column: Column) {
    const initial = column === 'Date' || column === 'Solves' ? -1 : 1;
    if (column !== sort) { sort = column; direction = initial; }
    else if (direction === initial) direction = -initial;
    else sort = undefined;
    cursor = 0;
  }
  const reorderable = $derived(!sort && !query.trim() && !renaming && !editingEvent);
  let scroll = $state<HTMLDivElement>(null!);
  let drag = $state<{ id: string; pointer: number; target: string; y: number; x: number }>();
  let frame = 0;
  let pending: { id: string; pointer: number; x: number; y: number; since: number; row: HTMLElement } | undefined;
  let suppressClick = false;

  function trackDrag() {
    if (!drag) return;
    const box = scroll.getBoundingClientRect();
    if (drag.x >= box.left && drag.x <= box.right) {
      if (drag.y < box.top + 30) scroll.scrollTop -= 8;
      else if (drag.y > box.bottom - 30) scroll.scrollTop += 8;
    }
    const row = document.elementFromPoint(drag.x, drag.y)?.closest<HTMLElement>('tr[data-session]');
    drag.target = row && scroll.contains(row) ? row.dataset.session! : '';
    frame = requestAnimationFrame(trackDrag);
  }
  function cancelDrag() {
    pending = undefined;
    cancelAnimationFrame(frame);
    drag = undefined;
  }
  function beginDrag() {
    if (!pending) return;
    const { id, pointer, x, y, row } = pending;
    pending = undefined;
    row.setPointerCapture(pointer);
    drag = { id, pointer, target: id, x, y };
    suppressClick = true;
    trackDrag();
  }
  function startDrag(e: PointerEvent, id: string) {
    if (!reorderable || !e.isPrimary || e.button !== 0 || !(e.target instanceof Element)
      || e.target.closest('.row-action,input')) return;
    pending = { id, since:performance.now(), pointer: e.pointerId, x: e.clientX, y: e.clientY, row: e.currentTarget as HTMLElement };
  }
  function movePointer(e: PointerEvent) {
    if (pending?.pointer === e.pointerId && Math.hypot(e.clientX - pending.x, e.clientY - pending.y) >= 5) {
      if (e.pointerType === 'touch' && performance.now() - pending.since < 300) cancelDrag();
      else beginDrag();
    }
    if (drag?.pointer === e.pointerId) { drag.x = e.clientX; drag.y = e.clientY; }
  }
  function drop(e: PointerEvent) {
    if (drag?.pointer === e.pointerId && reorderable) {
      const row = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('tr[data-session]');
      if (row && scroll.contains(row)) sessions.move(drag.id, row.dataset.session!);
    }
    if (drag?.pointer === e.pointerId || pending?.pointer === e.pointerId) cancelDrag();
  }
  function preventScrollWhileDragging(e: TouchEvent) {
    if (drag && e.cancelable) e.preventDefault();
  }
  async function newSession() {
    let number = sessions.rows.length + 1;
    while (sessions.rows.some(row => row.name === 'Session ' + number)) number++;
    name = 'Session ' + number;
    eventId = sessions.active.eventId; eventOpen = false;
    editingEvent = ''; creating = true; await tick(); nameInput?.focus(); nameInput?.select();
  }
  async function rename(session: Session) {
    editingEvent = ''; name = session.name; renaming = session.id;
    await tick(); renameInput?.focus(); renameInput?.select();
  }
  function finishRename(session: Session, save: boolean) {
    if (renaming !== session.id) return;
    if (save && name.trim()) sessions.rename(session, name.trim());
    renaming = '';
  }
  function save() {
    if (!name.trim()) return;
    sessions.create(name.trim(), eventId); choose(sessions.active);
  }
  function navigate(e: KeyboardEvent) {
    if (e.isComposing || !rows.length) return;
    if (e.key === 'Enter') { e.preventDefault(); choose(rows[cursor].session); }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault(); cursor = (cursor + (e.key === 'ArrowDown' ? 1 : -1) + rows.length) % rows.length;
      dialog.querySelectorAll('tbody tr:has(.name-cell)')[cursor]?.scrollIntoView({block:'nearest'});
    }
  }
  function listShortcut(e: KeyboardEvent) {
    if (creating || renaming || editingEvent || actionsFor || e.isComposing || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      if (e.target !== search) dialog.focus();
      navigate(e);
      return;
    }
    if (e.target === search) { if (e.key === 'Enter') navigate(e); return; }
    if (e.key.toLowerCase() === 'n') { e.preventDefault(); if (!e.repeat) void newSession(); return; }
    if (/^[1-9]$/.test(e.key)) {
      const row = rows[Number(e.key) - 1];
      if (row && !e.repeat) { e.preventDefault(); choose(row.session); }
    } else if (e.target === dialog) {
      if (/^\p{L}$/u.test(e.key)) {
        e.preventDefault(); query += e.key; cursor = 0; search?.focus();
      } else navigate(e);
    }
  }
  const date = new Intl.DateTimeFormat(undefined,{ month:'short',day:'numeric' });
  onMount(() => {
    dialog.showModal();
    dialog.focus();
    if (editCurrentEvent) editingEvent = sessions.activeId;
    dialog.addEventListener('touchmove', preventScrollWhileDragging, { passive: false });
    return () => { dialog.removeEventListener('touchmove', preventScrollWhileDragging); cancelDrag(); }; });
</script>
{#snippet pencilIcon()}<svg width="15" height="15" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" aria-hidden="true"><path d="m3 13 10-10 4 4L7 17l-5 1zM11 5l4 4"/></svg>{/snippet}
{#snippet eventsList(selected: string, pick: (id: string) => void, cancel: () => void)}
  <div class="event-list">
    <SearchList options={timerEvents} {selected} keyOf={event => event.id} textOf={event => event.search}
      normalize={query => query.replaceAll('×','x')} label="Search events" onescape={cancel} onchoose={event => pick(event.id)}>
      {#snippet icon(option)}<EventIcon id={option.id} />{/snippet}
    </SearchList>
  </div>
{/snippet}
<svelte:window onpointermove={movePointer} onpointerup={drop} onpointercancel={cancelDrag} onblur={cancelDrag} />
<dialog onpointerdowncapture={() => suppressClick = false} onclickcapture={e => {
  if (suppressClick && e.detail) { e.preventDefault(); e.stopPropagation(); suppressClick = false; return; }
  if (e.target instanceof Element && !e.target.closest('.more,.action-menu')) actionsFor = '';
}} class:list={!creating} bind:this={dialog} onkeydown={listShortcut} aria-label="Sessions" oncancel={e => { if (actionsFor) { e.preventDefault(); actionsFor = ''; pencil?.focus({ preventScroll:true }); } else if (editingEvent) { e.preventDefault(); closeRowEditor(); } else if (eventOpen) { e.preventDefault(); closeEvents(); } else close(); }} onclick={e => { if (e.target === dialog) close(); }}>
  <div class="panel">
    <header><h2>Sessions</h2><button class="icon" aria-label="Close sessions" onclick={close}>×</button></header>
    {#if creating}
      <form onsubmit={e => { e.preventDefault(); save(); }}>
        <label for="session-name">New session</label>
        <input id="session-name" bind:this={nameInput} bind:value={name} autocomplete="off" />
          <label for="new-session-event">Scramble type</label>
          <button type="button" id="new-session-event" class="event-trigger" bind:this={eventTrigger} aria-expanded={eventOpen} aria-haspopup="listbox" onclick={() => eventOpen = !eventOpen}>
            <EventIcon id={eventId} />{timerEvents.find(event => event.id === eventId)?.label}
          </button>
          {#if eventOpen}{@render eventsList(eventId, id => { eventId = id; closeEvents(); }, closeEvents)}{/if}
        <button class="quiet" disabled={!name.trim()}>Create</button>
      </form>
    {:else}
      <input bind:this={search} bind:value={query} oninput={() => cursor = 0} aria-label="Search sessions" type="search" autocomplete="off" />
      <div class="scroll" bind:this={scroll}><table><thead><tr>
        {#each columns as col}<th aria-sort={sort === col ? direction === 1 ? 'ascending' : 'descending' : undefined}>
          <button onclick={() => order(col)}>{col}{sort === col ? direction === 1 ? ' ↑' : ' ↓' : ''}</button>
        </th>{/each}<th aria-label="Actions"></th>
      </tr></thead><tbody>
        {#each rows as row,i (row.session.id)}
          <tr data-session={row.session.id} class:reorderable onpointerdown={e => startDrag(e, row.session.id)}
            oncontextmenu={e => { if (pending || drag) e.preventDefault(); }}
            class:drop-above={drag?.target === row.session.id && rows.findIndex(r => r.session.id === drag?.id) > i}
            class:drop-below={drag?.target === row.session.id && rows.findIndex(r => r.session.id === drag?.id) < i}
            class:current={row.session.id === sessions.activeId} class:highlight={i === cursor} onclick={e => { if (!(e.target instanceof Element && e.target.closest('button,input'))) choose(row.session); }}>
            <td><div class="name-cell"><span class="ordinal" aria-hidden="true">{i + 1}</span>
              {#if renaming === row.session.id}
                <input class="rename-input" bind:this={renameInput} bind:value={name} aria-label="Session name" autocomplete="off"
                  onblur={() => finishRename(row.session,true)} onkeydown={e => {
                    if (!e.isComposing && (e.key === 'Enter' || e.key === 'Escape')) {
                      e.preventDefault(); e.stopPropagation(); finishRename(row.session,e.key === 'Enter'); dialog.focus();
                    }
                  }} />
              {:else}
                <button class="name" aria-keyshortcuts={i < 9 ? String(i + 1) : undefined} aria-current={row.session.id === sessions.activeId ? 'true' : undefined} onclick={() => choose(row.session)}>{row.session.name}</button>
                {#if !mobileControls.current}<button class="row-action pencil" aria-label={'Rename ' + row.session.name} onclick={() => rename(row.session)}>
                  {@render pencilIcon()}
                </button>{/if}
              {/if}
            </div></td>
            <td><div class="event-cell"><span class="event" title={row.event.label} aria-label={row.event.label}><EventIcon id={row.event.id} />{row.event.label.replace(' Blindfolded',' BLD').replace(' One-Handed',' OH')}</span>
              {#if !mobileControls.current}<button class="row-action pencil" aria-label={'Edit event for ' + row.session.name} aria-expanded={editingEvent === row.session.id}
                onclick={e => { pencil = e.currentTarget; editingEvent = editingEvent === row.session.id ? '' : row.session.id; }}>{@render pencilIcon()}</button>{/if}
            </div></td>
            <td>{row.count}</td><td title={new Date(row.session.used).toLocaleString()}>{date.format(row.session.used)}</td>
            <td class="actions">{#if mobileControls.current}
              <button class="more row-action" aria-label={'Actions for ' + row.session.name} aria-expanded={actionsFor === row.session.id}
                onclick={e => { pencil = e.currentTarget; editingEvent = ''; actionsFor = actionsFor === row.session.id ? '' : row.session.id; }}>•••</button>
            {:else}<button class="row-action trash" aria-label={'Delete ' + row.session.name} onclick={() => confirmDelete(row.session)}>
              <svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 5h14M7 5V3h6v2M5 5l1 12h8l1-12M8 8v6m4-6v6"/></svg>
            </button>{/if}</td>
          </tr>
          {#if mobileControls.current && actionsFor === row.session.id}
            <tr><td colspan="5"><div class="action-menu">
              <button onclick={() => { actionsFor = ''; void rename(row.session); }}>Rename</button>
              <button onclick={() => { actionsFor = ''; editingEvent = row.session.id; }}>Change event</button>
              <button class="trash" onclick={() => { actionsFor = ''; void confirmDelete(row.session); }}>Delete</button>
            </div></td></tr>
          {/if}
          {#if editingEvent === row.session.id}
            <tr><td colspan="5">{@render eventsList(row.session.eventId, id => { changeEvent(row.session, id); closeRowEditor(); }, closeRowEditor)}</td></tr>
          {/if}
        {:else}<tr><td colspan="5">No matches</td></tr>{/each}
      </tbody></table></div>
      <footer><button class="quiet" aria-keyshortcuts="N" onclick={newSession}>New session <kbd>N</kbd></button></footer>
    {/if}
  </div>
</dialog>
{#if deleting}
  <dialog class="confirm" aria-labelledby="delete-title" bind:this={confirmation} onclose={() => deleting = undefined}>
    <h2 id="delete-title">Delete {deleting.name}</h2>
    <div><button class="quiet" onclick={() => confirmation?.close()}>Cancel</button><button class="quiet destructive" onclick={remove}>Delete</button></div>
  </dialog>
{/if}
<style>
  .confirm { width:min(330px,calc(100vw - 24px)); padding:18px; }
  .confirm h2 { overflow-wrap:anywhere; }
  .confirm div { display:flex; justify-content:flex-end; gap:8px; margin-top:20px; }
  .destructive { background:var(--error); border-color:var(--error); color:white; }
  .destructive:hover { background:var(--error); border-color:var(--error); }
  .actions { width:1%; padding-inline:0; }
  .more { min-width:44px; opacity:1; color:var(--muted); letter-spacing:1px; }
  .action-menu { display:flex; flex-wrap:wrap; justify-content:flex-end; background:var(--subtle); }
  .action-menu button { padding:8px 12px; }
  .trash { color:var(--error); }
  dialog { color:var(--ink); background:var(--surface); border:1px solid var(--line); border-radius:8px; padding:0; width:min(560px,calc(100vw - 24px)); max-height:85dvh; box-shadow:0 12px 48px #0002; }
  dialog.list { --gutter:clamp(6px,1.5vmin,20px); width:min(760px,calc(100% - 2 * var(--gutter))); height:min(720px,86dvh); max-width:none; max-height:none; }
  .list .panel { height:100%; grid-template-rows:auto auto minmax(0,1fr) auto; }
  dialog::backdrop { background:#0003; }
  .panel { padding:14px; display:grid; gap:10px; }
  header,footer { display:flex; align-items:center; gap:8px; } header { justify-content:space-between; }
  h2 { font-size:18px; margin:0; } button { background:transparent; border:0; }
  .icon { font-size:22px; width:44px; } .scroll { min-height:0; overflow:auto; overscroll-behavior:contain; }
  table { width:100%; border-collapse:collapse; text-align:left; font-size:14px; }
  th { position:sticky; top:0; background:var(--surface); color:var(--muted); font-weight:400; }
  th button,.name { text-align:left; padding:4px 6px; } td { border-top:1px solid var(--line); padding:2px 6px; }
  td:first-child { padding:0; width:44%; } .name-cell { display:flex; align-items:center; padding-left:6px; } .name { flex:1; min-width:0; overflow-wrap:anywhere; }
  .pencil { color:var(--muted); } .row-action { opacity:0; flex:none; } .row-action:focus-visible { opacity:1; }
  @media (hover:hover) { tr:hover .row-action { opacity:1; } }
  @media (hover:none), (pointer:coarse) { .row-action { opacity:1; min-width:44px; } }
  .rename-input { min-width:0; width:100%; margin:2px 4px; }
  .highlight { background:var(--subtle); }
  kbd { margin-left:5px; color:var(--muted); font:12px var(--font); }
  .ordinal { min-width:2ch; flex-shrink:0; text-align:right; font-size:12px; color:var(--muted); font-variant-numeric:tabular-nums; }
  .reorderable,.reorderable .name { cursor:grab; user-select:none; -webkit-touch-callout:none; }
  .reorderable:active,.reorderable:active .name { cursor:grabbing; }
  .drop-above td { box-shadow:inset 0 2px var(--accent); }
  .drop-below td { box-shadow:inset 0 -2px var(--accent); }
  tbody tr:not(.reorderable) { cursor:pointer; } .current { background:var(--accent-soft); } tr:not(.current):hover td { background:var(--subtle); }
  .event-cell { display:flex; align-items:center; justify-content:space-between; }
  .event { display:inline-flex; align-items:center; gap:4px; font-size:12px; white-space:nowrap; }
  footer { border-top:1px solid var(--line); padding-top:8px; }
  form { display:grid; gap:10px; } form .quiet { justify-self:end; }
  .event-trigger { display:flex; align-items:center; gap:10px; padding:8px 12px; border:1px solid var(--line); border-radius:5px; }
  .event-list { --list-height:min(240px,32dvh); padding:4px; border:1px solid var(--line); border-radius:5px; }
  @media (pointer:fine) { tbody button, th button { min-height:30px; } }
  @media(max-width:400px) { .panel { padding:8px; } td { padding-inline:3px; } table { font-size:13px; } }
</style>

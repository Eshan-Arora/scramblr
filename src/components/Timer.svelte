<script lang="ts">
  import { onMount, tick, type Snippet } from 'svelte';
  import type { ScrambleHistory } from '../lib/scramble-history.svelte';
  import type { Sessions, Session, Solve, Penalty } from '../lib/sessions.svelte';
  import SolveActions from './SolveActions.svelte';
  import TypedTime from './TypedTime.svelte';
  import SessionsDialog from './SessionsDialog.svelte';
  import ScrambleDiagram from './ScrambleDiagram.svelte';
  import ScrambleText from './ScrambleText.svelte';
  import EventIcon from './EventIcon.svelte';
  import { isEditing } from '../lib/shortcuts';
  import type { Settings } from '../lib/settings';
  let { sessions, scrambles, settings, active, menuOpen, toggleSidebar, modifier, navigation }: {
    sessions: Sessions; scrambles: ScrambleHistory;
    settings: Settings; active: boolean; menuOpen: boolean; toggleSidebar: () => void; modifier: string; navigation: Snippet;
  } = $props();
  let showTimes = $state(false);
  let phase = $state<'idle' | 'inspection-pending' | 'inspecting' | 'holding' | 'ready' | 'cancel-ready' | 'running'>('idle');
  $effect(()=>{if(scrambles.event.id!==sessions.event.id)scrambles.select(sessions.event,true);});
  let elapsed = $state(0);
  let sessionsOpen = $state(false);
  let deleting = $state<Solve>();
  let confirmation: HTMLDialogElement;
  let confirmButton = $state<HTMLButtonElement>();
  let deleteFailed = $state(false);
  async function requestDelete(solve: Solve) {
    deleting = solve;
    deleteFailed = false;
    await tick();
    confirmation.showModal();
    confirmButton?.focus();
  }
  async function confirmDelete() {
    if (!deleting) return;
    if (!await sessions.removeSolve(deleting)) { deleteFailed = true; return; }
    confirmation.close();
    await tick();
    if (!typing) document.querySelector('main')?.focus({ preventScroll:true });
  }
  const solves = $derived(sessions.solves);
  const total = $derived(sessions.total);
  const stats = $derived.by(() => {
    const single = {label:'Solve',current:solves[0]?result(solves[0]):'—',best:sessions.bests?result(sessions.bests.single):'—'};
    const averageTime = (score?: number) => score === undefined ? '—' : score === Infinity ? 'DNF' : format(score * 10);
    return [single, ...sessions.averages.map(({ size, current }) => ({
      label: 'ao' + size, current: averageTime(current), best: averageTime(sessions.bests?.averages.get(size))
    }))];
  });
  const solveCount = $derived(total + (total === 1 ? ' solve' : ' solves'));
  let list = $state<HTMLElement>();
  const newestId = $derived(solves[0]?.id);
  $effect(() => { if (newestId && list) list.scrollTop = 0; });
  const highlightedId = $derived(scrambles.failed ? undefined : scrambles.current?.solveId);
  $effect(() => {
    if (!highlightedId || !list) return;
    // Recheck the row when the mobile ledger opens.
    void showTimes;
    const row = list.querySelector('summary[aria-current="true"]');
    if (!row || !list.clientHeight) return;
    const bounds = list.getBoundingClientRect();
    const { top, bottom } = row.getBoundingClientRect();
    if (top < bounds.top) list.scrollTop += top - bounds.top;
    else if (bottom > bounds.bottom) list.scrollTop += bottom - bounds.bottom;
  });
  function closeSessions() {
    sessionsOpen = false; editCurrentEvent = false;
    tick().then(() => (document.querySelector<HTMLElement>('[data-time-input]') ?? document.querySelector('main'))?.focus({ preventScroll:true }));
  }
  function chooseSession(session: Session) {
    sessions.select(session);
    scrambles.select(sessions.event, true);
    closeSessions();
  }
  function deleteSession(session: Session) {
    const previous = sessions.activeId;
    sessions.remove(session);
    if (previous !== sessions.activeId) scrambles.select(sessions.event, true);
  }
  function changeEvent(session: Session, id: string) {
    sessions.setEvent(session, id);
    if (session.id === sessions.activeId) scrambles.select(sessions.event);
  }
  let editCurrentEvent = $state(false);
  let held: 'key' | 'pointer' | null = null;
  let started = 0;
  let pressed = 0;
  const inspectionRestartDelayMs = 500;
  let inspectionAllowedAt = 0;
  let frame = 0;
  let readyTimeout: ReturnType<typeof setTimeout>;
  let inspectionStart = $state<number | null>(null);
  let inspectionPenalty: Penalty | undefined;
  const typing = $derived(settings.timerInput === 'typing');
  const useInspection = $derived(!typing && settings.inspection && (settings.blindInspection || !sessions.active.eventId.endsWith('bf')));
  const display = $derived.by(() => {
    if (inspectionStart !== null) {
      if (settings.timerUpdate === 'none') return 'inspect';
      if (elapsed >= 17000) return 'DNF';
      if (elapsed >= 15000) return '+2';
      const seconds = Math.floor(elapsed / 1000);
      return String(settings.inspectionDirection === 'up' ? seconds : 15 - seconds);
    }
    if (phase === 'running') {
      if (settings.timerUpdate === 'none' || settings.timerUpdate === 'inspection') return 'solve';
      return format(elapsed, settings.timerUpdate === '0.1' ? 1 : 2);
    }
    return solves[0] ? result(solves[0]) : '0.00';
  });
  function result(solve: Solve) {
    if (solve.penalty === 'DNF') return 'DNF';
    if (solve.penalty === '+2') return format(solve.timeMs + 2000) + '+';
    return format(solve.timeMs);
  }
  function format(ms: number, digits = 2) {
    const hundredths = Math.floor(ms / 10);
    const seconds = Math.floor(hundredths / 100);
    const fraction = String(hundredths % 100).padStart(2, '0').slice(0, digits);
    return seconds >= 60 ? `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}.${fraction}` : `${seconds}.${fraction}`;
  }
  function draw() { elapsed = performance.now() - (inspectionStart ?? started); frame = requestAnimationFrame(draw); }
  function stop() {
    const stoppedAt = performance.now();
    elapsed = stoppedAt - started;
    inspectionAllowedAt = stoppedAt + inspectionRestartDelayMs;
    cancelAnimationFrame(frame); phase = 'idle';
    recordTime(elapsed, inspectionPenalty);
  }
  function recordTime(ms: number, penalty?: Penalty) {
    const entry = scrambles.current;
    if (!entry || scrambles.busy || scrambles.failed) return false;
    entry.solveId = sessions.record(ms, entry.text, scrambles.event.id, penalty);
    void scrambles.advance();
    return true;
  }
  function press(source: 'key' | 'pointer') {
    if (!active || sessionsOpen || held) return;
    held = source;
    if (phase === 'running') { stop(); return; }
    if (scrambles.busy || scrambles.failed) return;
    if (phase === 'idle' && useInspection) {
      if (performance.now() >= inspectionAllowedAt) phase = 'inspection-pending';
      return;
    }
    pressed = performance.now(); phase = 'holding';
    readyTimeout = setTimeout(() => { if (held && active) phase = 'ready'; }, 300);
  }
  function release(source: 'key' | 'pointer') {
    if (held !== source) return;
    held = null; clearTimeout(readyTimeout);
    if (phase === 'inspection-pending' && active) {
      inspectionStart = performance.now(); elapsed = 0; phase = 'inspecting';
      if (settings.timerUpdate !== 'none') frame = requestAnimationFrame(draw);
      return;
    }
    if ((phase === 'holding' || phase === 'ready') && active && performance.now() - pressed >= 300) {
      started = performance.now();
      const inspected = inspectionStart === null ? 0 : started - inspectionStart;
      inspectionPenalty = inspected >= 17000 ? 'DNF' : inspected >= 15000 ? '+2' : undefined;
      cancelAnimationFrame(frame); inspectionStart = null; elapsed = 0; phase = 'running';
      if (settings.timerUpdate === 'actual' || settings.timerUpdate === '0.1') frame = requestAnimationFrame(draw);
    } else if (phase === 'holding' || phase === 'ready') phase = inspectionStart === null ? 'idle' : 'inspecting';
  }
  let touch: { id: number; x: number; y: number; canSwipe: boolean; moved: boolean } | null = null;

  let cancelProgress = $state(0);

  function touchDown(e: PointerEvent & { currentTarget: HTMLButtonElement }) {
    if (e.pointerType !== 'touch' || !e.isPrimary || e.button !== 0 || held || !active || sessionsOpen) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    touch = { id: e.pointerId, x: e.clientX, y: e.clientY, canSwipe: phase === 'idle' && !scrambles.busy, moved: false };
    press('pointer');
  }

  function touchMove(e: PointerEvent) {
    if (!touch || touch.id !== e.pointerId || touch.moved) return;
    const down = e.clientY - touch.y;
    if (phase === 'ready' || phase === 'cancel-ready') {
      cancelProgress = down > 1.5 * Math.abs(e.clientX - touch.x) ? Math.min(1, down / 48) : 0;
      if (cancelProgress === 1) touch.canSwipe = false;
      phase = cancelProgress === 1 ? 'cancel-ready' : 'ready';
      if (cancelProgress > 0) return;
    }
    if (!touch.canSwipe) return;
    if (Math.hypot(e.clientX - touch.x, e.clientY - touch.y) < 16) return;
    touch.moved = true;
    clearTimeout(readyTimeout);
    phase = 'idle';
  }

  function touchUp(e: PointerEvent) {
    if (touch?.id !== e.pointerId) return;
    touchMove(e);
    if (phase === 'cancel-ready') { cancelHold(); return; }
    cancelProgress = 0;
    const { x, y, moved } = touch;
    touch = null;
    release('pointer');
    const right = e.clientX - x;
    if (moved && active && !sessionsOpen && right >= 48 && right > 1.5 * Math.abs(e.clientY - y)) {
      void scrambles.advance();
    }
  }

  function cancelHold() {
    cancelProgress = 0;
    touch = null;
    held = null; clearTimeout(readyTimeout);
    if (phase !== 'running') { cancelAnimationFrame(frame); inspectionStart = null; phase = 'idle'; }
  }
  $effect(() => { if (!active) { cancelHold(); sessionsOpen = false; } });
  function keydown(e: KeyboardEvent) {
    if (sessionsOpen || deleting || e.key === 'Control') return;
    const timeInput = e.target instanceof HTMLInputElement && e.target.hasAttribute('data-time-input') ? e.target : null;
    if (e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey && (e.code === 'KeyZ' || e.key.toLowerCase() === 'z')) {
      if (active && phase === 'idle' && !held && (timeInput || !isEditing(e.target)) && !e.isComposing && !e.defaultPrevented) {
        e.preventDefault();
        if (!e.repeat && solves[0]) void requestDelete(solves[0]);
      }
      return;
    }
    if (e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey && ['1', '2', '3'].includes(e.key)) {
      const latest = solves[0];
      if (active && phase === 'idle' && latest && !e.isComposing && (timeInput || !isEditing(e.target))) {
        e.preventDefault();
        if (!e.repeat) sessions.setPenalty(latest, e.key === '2' ? '+2' : e.key === '3' ? 'DNF' : undefined);
      }
      return;
    }
    if (active && !menuOpen && phase === 'idle' && (e.key === 's' || e.key === 'e') && !e.repeat && !e.metaKey && !e.ctrlKey && !e.altKey && !e.isComposing && !isEditing(e.target)) {
      e.preventDefault(); editCurrentEvent = e.key === 'e'; sessionsOpen = true; return;
    }
    if (active && phase === 'running' && !e.repeat) { e.preventDefault(); cancelHold(); stop(); return; }
    if (e.key === 'Escape') { cancelHold(); return; }
    const arrow = e.key === 'ArrowLeft' || e.key === 'ArrowRight';
    const navigateFromField = arrow && timeInput?.value === '' && !e.shiftKey && !e.altKey;
    if (!active || e.repeat || e.metaKey || e.ctrlKey || (e.altKey && !arrow) || e.isComposing || (isEditing(e.target) && !navigateFromField) || (e.target instanceof HTMLElement && e.target.closest('nav,summary,[role="dialog"],button:not(.timer)'))) return;
    if (arrow) {
      e.preventDefault();
      if (phase !== 'idle' || held || scrambles.busy) return;
      if (e.key === 'ArrowRight') void scrambles.advance();
      else scrambles.previous();
      return;
    }
    if (typing || e.code !== 'Space') return;
    e.preventDefault(); press('key');
  }
  function keyup(e: KeyboardEvent) { if (e.code === 'Space') { if (held === 'key') e.preventDefault(); release('key'); } }
  onMount(() => {
    if (scrambles.position < 0) void scrambles.advance();
    const visibility = () => { if (document.hidden) cancelHold(); };
    document.addEventListener('visibilitychange', visibility);
    return () => { cancelHold(); cancelAnimationFrame(frame); document.removeEventListener('visibilitychange', visibility); };
  });
</script>
<svelte:window onkeydown={keydown} onkeyup={keyup} onblur={cancelHold} />
<div class="workspace">
<aside aria-label={menuOpen ? 'Navigation panel' : 'Session ledger'}>
  <header><strong>scramblr</strong><button class="menu-button" aria-label={menuOpen ? 'Close sidebar' : 'Open sidebar'} aria-expanded={menuOpen} title={modifier+'B'} onclick={toggleSidebar}>
    <svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true">{#if menuOpen}<path d="M16 10H4m6-6-6 6 6 6"/>{:else}<path d="M3 5h14M3 10h14M3 15h14"/>{/if}</svg>
  </button></header>
  {#if menuOpen}{@render navigation()}{:else}
  <button class="session-trigger" aria-haspopup="dialog" aria-label={'Sessions: ' + sessions.active.name} aria-keyshortcuts="S" title={sessions.event.label} disabled={phase !== 'idle'} onclick={() => { editCurrentEvent = false; sessionsOpen = true; }}><EventIcon id={sessions.active.eventId} /><span>{sessions.active.name}</span><kbd>S</kbd></button>
  <button class="times-toggle" aria-expanded={showTimes} onclick={() => showTimes = !showTimes}>{solveCount}<span aria-hidden="true">{showTimes ? '▴' : '▾'}</span></button>
  <section class="history" class:visible={showTimes} aria-label="Session times">
    <div class="ledger-heading">{solveCount}</div>
    <div class="results" bind:this={list}>
      {#each solves as solve,i (solve.id)}
        <details><summary aria-current={solve.id === highlightedId ? 'true' : undefined}><span>{total-i}</span><b>{result(solve)}</b></summary>
          <p>{solve.scramble}</p>
          <SolveActions {solve} canRemove={phase === 'idle'} remove={() => requestDelete(solve)} toggle={penalty => sessions.setPenalty(solve, solve.penalty === penalty ? undefined : penalty)} />
        </details>
      {:else}<p class="empty">No solves yet</p>{/each}
      {#if solves.length < total}<button class="quiet" onclick={()=>sessions.limit+=100}>Show older solves</button>{/if}
    </div>
  </section>
  {/if}
</aside>
<section class="timer-page" aria-label="Solve timer">
  {#if useInspection}
    <span class="inspection-indicator" role="img" aria-label="Inspection on" title="Inspection on">
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 6.5V12l3.5 2"/></svg>
    </span>
  {/if}
  {#if sessionsOpen}<SessionsDialog {deleteSession} {sessions} {changeEvent} {editCurrentEvent} choose={chooseSession} close={closeSessions} />{/if}
  {#if sessions.saveFailed}<p role="status">Couldn’t save session data on this device.</p>{/if}
  <ScrambleText {scrambles} idle={phase === 'idle'} />
  {#if typing}
    {#key sessions.activeId}<TypedTime {format} save={recordTime} available={!scrambles.busy && !scrambles.failed && !!scrambles.current}
      active={active && !menuOpen && !sessionsOpen && !deleting} />{/key}
  {:else}
  <button class="timer" class:holding={phase === 'holding' || phase === 'cancel-ready'} class:ready={phase === 'ready'} data-phase={phase}
    aria-label={phase === 'running' ? 'Stop timer' : inspectionStart !== null ? 'Inspecting. Hold, then release to solve' : useInspection ? 'Start inspection' : `Time ${display}. Hold, then release to start`}
    onpointerdown={touchDown} onpointermove={touchMove} onpointerup={touchUp}
    onpointercancel={e => { if (touch?.id === e.pointerId) cancelHold(); }}
    onlostpointercapture={e => { if (touch?.id === e.pointerId) cancelHold(); }} oncontextmenu={e => e.preventDefault()}>{display}</button>
  {/if}
  {#if phase === 'inspecting'}
    <button class="quiet cancel-inspection" aria-label="Cancel inspection" onclick={cancelHold}>Cancel</button>
  {/if}
  {#if cancelProgress > 0}
    <div class="cancel-zone" style:--progress={cancelProgress} role="status">
      {#if phase === 'cancel-ready'}Release to cancel{/if}
    </div>
  {/if}
  {#if scrambles.failed}<button class="quiet" onclick={() => void scrambles.advance()}>Retry</button>{/if}
  <footer>
  <div class="mobile-average" aria-label="Current average of five">ao5 <strong>{stats.find(column => column.label === 'ao5')?.current ?? '—'}</strong></div>
  <div class="stats">
    <table aria-label="Session statistics">
      <thead><tr><td></td>{#each stats as column}<th scope="col">{column.label}</th>{/each}</tr></thead>
      <tbody>
        <tr><th scope="row">Current</th>{#each stats as column}<td>{column.current}</td>{/each}</tr>
        <tr><th scope="row">Best</th>{#each stats as column}<td>{column.best}</td>{/each}</tr>
      </tbody>
    </table>
  </div>
  {#if scrambles.position >= 0 && !scrambles.failed}
    {#key scrambles.event.id}
      <ScrambleDiagram eventId={scrambles.event.id} label={scrambles.event.label} scramble={scrambles.text} />
    {/key}
  {/if}
  </footer>
</section>
</div>
<dialog bind:this={confirmation} aria-labelledby="delete-solve-title" onclose={() => deleting = undefined}
  onkeydown={e => e.stopPropagation()}>
  {#if deleting}
    <h2 id="delete-solve-title">Delete solve of {result(deleting)}?</h2>
    {#if deleteFailed}<p role="alert">Couldn’t delete this solve. Try again.</p>{/if}
    <div class="confirm-actions">
      <button class="quiet" onclick={() => confirmation.close()}>Cancel</button>
      <button class="quiet destructive" bind:this={confirmButton} onclick={confirmDelete}>Delete</button>
    </div>
  {/if}
</dialog>
<style>
  dialog { width:min(330px,calc(100vw - 24px)); padding:18px; border:1px solid var(--line); border-radius:8px; color:var(--ink); background:var(--surface); }
  dialog::backdrop { background:#0003; }
  dialog h2 { margin:0; font-size:18px; }
  .confirm-actions { display:flex; justify-content:flex-end; gap:8px; margin-top:20px; }
  .destructive { background:var(--error); color:white; border-color:var(--error); }
  @media (hover:hover) { .destructive:hover { background:var(--error); border-color:var(--error); } }
  .timer-page { display:flex; flex-direction:column; position:relative; min-height:100svh; padding:clamp(110px, 24svh, 280px) 24px 40px; text-align:center; container-type:inline-size; }
  footer { display:flex; flex-wrap:wrap; justify-content:space-between; align-items:flex-end; gap:16px; margin-top:auto; padding-top:32px; }
  footer :global(.diagram) { margin-left:auto; }
  .mobile-average { display:none; }
  .stats { min-width:0; max-width:100%; overflow-x:auto; position:relative; }
  .stats table { border-collapse:collapse; font-variant-numeric:tabular-nums; }
  .stats td,.stats th { padding:6px clamp(7px,1.8vw,24px); text-align:right; white-space:nowrap; }
  .stats th { color:var(--muted); font-size:15.6px; font-weight:normal; }
  .stats thead { border-bottom:1px solid var(--line); }
  .stats tbody th { padding-left:0; text-align:left; }
  .stats tbody td { font-size:19.2px; }
  .inspection-indicator { position:absolute; top:12px; right:16px; display:grid; place-items:center; width:28px; height:28px; color:var(--accent); background:var(--accent-soft); border:1px solid var(--line); border-radius:6px; }
  .workspace { display:grid; grid-template-columns:var(--sidebar-width) minmax(0,1fr); min-height:100svh; }
  aside { position:sticky; top:0; align-self:start; height:100dvh; display:flex; flex-direction:column; min-width:0; border-right:1px solid var(--line); background:var(--surface); z-index:6; }
  header { display:flex; justify-content:space-between; align-items:center; padding:12px 14px 12px 20px; }
  header strong { font-size:20px; letter-spacing:-.7px; }
  .menu-button { display:grid; place-items:center; width:44px; border:0; border-radius:5px; color:var(--accent); background:transparent; }
  @media (hover:hover) { .menu-button:hover { background:var(--accent-soft); } }
  .history { display:flex; flex-direction:column; min-height:0; padding:22px 14px 8px; }
  .ledger-heading,.times-toggle,summary { display:flex; justify-content:space-between; align-items:center; gap:8px; }
  .ledger-heading { padding:0 3px 12px; }
  .ledger-heading, summary span,.empty { color:var(--muted); font-size:13px; }
  .results { overflow:auto; overscroll-behavior:contain; } details { border-top:1px solid var(--line); }
  summary { padding:7px 5px; min-height:44px; cursor:pointer; font-variant-numeric:tabular-nums; list-style:none; }
  summary[aria-current="true"] { background:var(--accent-soft); box-shadow:inset 3px 0 var(--accent); color:var(--accent); }
  summary::-webkit-details-marker { display:none; } details:first-child b { color:var(--accent); }
  details p { margin:0 5px 12px; font:13px/1.5 var(--font-mono); } .empty { margin:4px; }
  .times-toggle { display:none; }
  .session-trigger { width:100%; min-width:0; display:flex; align-items:center; gap:10px; text-align:left; background:transparent; border:0; border-block:1px solid var(--line); border-radius:0; padding:10px 18px; }
  .session-trigger:disabled { opacity:1; }
  @media (hover:hover) { .session-trigger:hover:enabled { background:var(--subtle); } }
  .session-trigger:focus-visible { outline-offset:-2px; }
  .session-trigger kbd { margin-left:auto; }
  .session-trigger span { overflow:hidden; white-space:nowrap; text-overflow:ellipsis; }
  kbd { font:12px var(--font); border:1px solid var(--line); padding:1px 4px; border-radius:3px; color:var(--muted); }
  @media (pointer:coarse) { kbd { display:none; } }
  .timer { display:block; margin:32px auto 0; padding:12px 24px; border:0; background:transparent; font-family:var(--font); font-size:clamp(64px, 10vw, 112px); font-weight:700; font-variant-numeric:tabular-nums; line-height:1.2; touch-action:none; user-select:none; -webkit-user-select:none; -webkit-touch-callout:none; }
  .timer { cursor:default; }
  .timer::after { content:''; position:absolute; inset:0; z-index:1; }
  .timer:focus-visible { outline:none; }
  .holding { color:var(--error); } .ready { color:#24844c; }
  .cancel-inspection { align-self:center; min-width:80px; }
  .cancel-zone { position:absolute; inset:auto 0 0; z-index:2; pointer-events:none; display:grid; place-items:center;
    min-height:calc(56px + env(safe-area-inset-bottom)); padding-bottom:env(safe-area-inset-bottom);
    background:linear-gradient(transparent, color-mix(in srgb, var(--error) 20%, var(--surface)));
    border-bottom:3px solid var(--error); color:var(--error); font-weight:bold; opacity:var(--progress); }
  .quiet { position:relative; z-index:2; }
  @media (any-pointer:coarse) {
    .workspace { -webkit-user-select:none; user-select:none; -webkit-touch-callout:none; }
    .workspace :global(dialog) { -webkit-user-select:auto; user-select:auto; -webkit-touch-callout:default; }
    .workspace :global(input) { -webkit-user-select:text; user-select:text; }
  }
  @media (max-width:767px) {
    .workspace { display:flex; flex-direction:column; }
    aside { position:relative; width:100%; height:auto; border:0; background:var(--surface); }
    header { min-height:calc(max(12px,env(safe-area-inset-top)) + 52px); padding: max(12px,env(safe-area-inset-top)) 16px 8px 64px; justify-content:flex-end; }
    .menu-button { display:none; }
    .session-trigger { padding-inline:12px; } .times-toggle { display:flex; background:transparent; border:0; text-align:left; padding:6px 14px; font-size:13px; }
    .times-toggle span { color:var(--muted); } .history { display:none; padding:0 12px; } .history.visible { display:flex; } .ledger-heading { display:none; } .results { max-height:30dvh; }
    aside { display:grid; grid-template-columns:minmax(0,1fr) auto; border-bottom:1px solid var(--line); }
    header,.history,aside :global(nav) { grid-column:1/-1; }
    .session-trigger,.times-toggle { border:0; border-top:1px solid var(--line); }
    footer { flex-wrap:nowrap; padding-top:18px; }
    .stats { display:none; }
    .mobile-average { display:flex; align-items:baseline; gap:8px; color:var(--muted); font-variant-numeric:tabular-nums; }
    .mobile-average strong { color:var(--ink); }
    .timer-page { flex:1; min-height:65svh; padding:clamp(32px,7svh,70px) 20px 32px; } .timer { margin-top:32px; font-size:72px; padding:12px 0; } }
</style>

<script lang="ts">
  import { onDestroy, tick } from 'svelte';
  import { liveQuery } from 'dexie';
  import AlgSheet from './AlgSheet.svelte';
  import { byKind, change, commFocus, saveCommFocus, write } from '../lib/storage';
  import { review, retryDelay, ReviewQueue } from '../lib/review';
  import { emptyComm, type CommCard } from '../lib/comm-card';
  import { type Attempt, blddb, correctGrade, jackSheet, label, nextComm, optionsFor, personalPlan,
    lessonsFor, preferenceChange, progress, selected, selectedStages, sheet, type Lesson } from '../lib/three-style';
  import type { Settings } from '../lib/settings';

  let { owner, settings, blocked }: { owner: string; settings: Settings; blocked: boolean } = $props();
  let cards = $state.raw(new Map<string, CommCard>());
  let focus = $state<string[]>([]);
  let draft = $state<string[]>([]);
  let expanded = $state<string[]>([]);
  let dialog: HTMLDialogElement;
  let algSheet: ReturnType<typeof AlgSheet>;
  let scroll: HTMLDivElement;
  let trainer: HTMLElement;
  let ready = $state(false);
  let busy = $state(false);
  let error = $state('');
  let pair = $state('');
  let origin = $state('');
  let revealed = $state(false);
  let changing = $state(false);
  let queue = new ReviewQueue();
  let history = $state<Attempt[]>([]);
  let cursor = $state(0);
  let paused: { pair: string; origin: string; revealed: boolean; changing: boolean };
  const past = $derived<Attempt | undefined>(history[cursor]);
  let numberTimer: number | undefined = $state();
  const course = $derived(personalPlan(cards));
  const milestones = $derived(course.milestones);
  const lessons = $derived(lessonsFor(milestones));
  const stages = $derived(selectedStages(lessons, focus));
  const stage = $derived(course.stageOf.get(pair));
  const later = $derived(stage && stage.name !== origin);
  const canGrade = $derived(revealed && !later);
  const total = $derived(stages.reduce((sum, m) => sum + m.pairs.length, 0));
  const done = $derived(stages.reduce((sum, m) => sum + progress(m, cards), 0));
  const complete = $derived(total > 0 && done === total);
  const preference = $derived(pair && selected(pair, cards));
  const base = $derived(course.hints.get(pair));
  const choices = $derived(pair ? optionsFor(pair, cards) : []);
  const picking = $derived(!preference || changing);
  $effect(() => {
    const user = owner;
    const sub = liveQuery(async () => ({
      rows: await byKind(user, 'comm').toArray(),
      // Keep this session on its selected drills even when another device syncs.
      saved: ready ? undefined : await commFocus(user)
    })).subscribe({
      next({ rows, saved }) {
        cards = new Map(rows.map(row => [row.entity, row.body as CommCard]));
        if (saved) {
          const first = lessons[1].drills[0];
          focus = selectedStages(lessons, saved).length ? saved : first ? [first.name] : [];
          ready = true;
        }
      },
      error() { error = 'Couldn’t load your commutators.'; }
    });
    return () => sub.unsubscribe();
  });

  $effect(() => {
    if (ready && !pair && stages.length) advance();
  });

  function advance(previous = '') {
    pair = nextComm(stages, cards, previous, Date.now(), queue);
    origin = course.stageOf.get(pair)?.name ?? '';
    revealed = changing = false;
  }

  function navigate(step: -1 | 1) {
    if (blocked || busy || cursor + step < 0 || cursor + step > history.length) return;
    cancelNumber();
    if (!past) paused = { pair, origin, revealed, changing };
    cursor += step;
    pair = past?.pair ?? paused.pair;
    origin = past ? course.stageOf.get(pair)!.name : paused.origin;
    revealed = past ? true : paused.revealed;
    changing = past ? false : paused.changing;
    error = '';
  }

  function openAlgs() {
    cancelNumber();
    algSheet.open();
  }

  async function openSelection() {
    cancelNumber();
    draft = lessons.flatMap(m => m.drills.filter(d => focus.includes(m.name) || focus.includes(d.name)).map(d => d.name));
    expanded = lessons.filter(m => !focus.includes(m.name) && m.drills.some(d => draft.includes(d.name))).map(m => m.name);
    dialog.showModal();
    dialog.focus({ preventScroll: true });
    await tick();
    const active = lessons.flatMap(m => m.drills).find(d => d.pairs.includes(pair));
    scroll.scrollTop = 0;
    const row = [...scroll.querySelectorAll<HTMLInputElement>('label input:checked')].find(input => input.value === active?.name);
    row?.parentElement?.scrollIntoView({ block: 'nearest' });
  }

  function toggleLesson(m: Lesson, checked: boolean) {
    const ids = m.drills.map(d => d.name);
    draft = draft.filter(id => !ids.includes(id));
    if (checked) draft = [...draft, ...ids];
  }

  const selection = $derived(lessons.flatMap(m => {
    const active = m.drills.filter(d => draft.includes(d.name));
    return active.length && active.length === m.drills.length ? [m.name] : active.map(d => d.name);
  }));

  function practice() {
    focus = selection;
    void saveCommFocus(owner, focus).catch(() => error = 'Couldn’t save selected comms.');
    queue = new ReviewQueue();
    history = [];
    cursor = 0;
    dialog.close();
    advance();
  }

  async function save(patch: Partial<CommCard>) {
    cancelNumber();
    if (busy || blocked || !pair) return;
    busy = true;
    error = '';
    const key = pair;
    if (patch.preferred) patch = preferenceChange(key, patch.preferred, cards);
    const next = { ...emptyComm, ...cards.get(key), ...patch };
    try {
      await write(owner, change('comm', key, 'create', next), change('comm', key, 'edit', patch));
      cards = new Map(cards).set(key, next);
      if (patch.preferred && patch.due === 0) {
        // Replaying an earlier grade must not restore the old algorithm's schedule.
        history = history.filter(attempt => attempt.pair !== key);
        cursor = history.length;
      }
      changing = false;
      return true;
    } catch {
      error = 'Couldn’t save this card. Try again.';
    } finally {
      busy = false;
    }
  }

  function defer() {
    if (busy || blocked || !later) return;
    cancelNumber();
    if (past) navigate(1);
    else advance(pair);
  }

  async function grade(good: boolean) {
    if (busy || blocked || !revealed || later) return;
    if (numberTimer !== undefined && (!await save({ preferred: choices[0][0] }) || later)) return;
    if (past) {
      if (past.good !== good) {
        const { updated, result } = correctGrade(history, cursor, good);
        if (!await save(result)) return;
        history = updated;
      }
      navigate(1);
      return;
    }
    const { level, due } = cards.get(pair) ?? emptyComm;
    const attempt = { pair, before: { level, due }, good, at: Date.now(), retry: retryDelay() };
    if (!await save(review(attempt.before, good, attempt.at, attempt.retry))) return;
    queue.record(pair);
    history.push(attempt);
    cursor = history.length;
    advance(pair);
  }

  function cancelNumber() {
    window.clearTimeout(numberTimer);
    numberTimer = undefined;
  }
  onDestroy(cancelNumber);

  function selectNumber(digit: number) {
    // Only 1 can start a two-digit choice in the current catalogue.
    if (numberTimer === undefined && digit === 1 && choices.length >= 10) {
      numberTimer = window.setTimeout(() => {
        cancelNumber();
        if (!blocked && picking && revealed) void save({ preferred: choices[0][0] });
      }, 500);
      return;
    }
    const number = numberTimer === undefined ? digit : 10 + digit;
    cancelNumber();
    const choice = choices[number - 1];
    if (choice) void save({ preferred: choice[0] });
  }

  function keydown(e: KeyboardEvent) {
    if (blocked || dialog?.open || !ready || e.altKey || e.metaKey || e.ctrlKey || e.isComposing) return;
    if (e.target instanceof Element && e.target.closest('nav, a, input, textarea, select, [contenteditable=true], dialog, [role=dialog], .menu-toggle, .drawer-close')) return;
    const key = e.key.toLowerCase();
    if (key === 'a' && !canGrade) {
      e.preventDefault();
      if (!e.repeat && !busy) openAlgs();
      return;
    }
    if (key === 's' || key === 'c' || key === 'm') {
      e.preventDefault();
      if (!e.repeat && !busy) void openSelection();
      return;
    }
    if (!pair) return;
    if (key === 'arrowleft' || (past && key === 'arrowright')) {
      e.preventDefault();
      if (!e.repeat) navigate(key === 'arrowleft' ? -1 : 1);
      return;
    }
    if (revealed && picking && /^\d$/.test(key)) {
      e.preventDefault();
      if (!e.repeat && !busy) selectNumber(Number(key));
      return;
    }
    if (e.code === 'Space' && e.target instanceof Element && e.target.closest('button:not(.front)')) return;
    if (e.code === 'Space' || (revealed && ['arrowright', 'a', 'g'].includes(key))) {
      e.preventDefault();
      if (e.repeat || busy) return;
      if (!revealed) revealed = true;
      else if (later) {
        if (e.code === 'Space' || key === 'arrowright') defer();
      } else if (past && e.code === 'Space') navigate(1);
      else void grade(key !== 'a');
    }
  }
</script>

<svelte:window onkeydown={keydown} onblur={cancelNumber} />
<section aria-label="3-Style" bind:this={trainer} tabindex="-1">
  <header>
    <h1>3-Style <span>UFR</span></h1>
    {#if total}{@render tally(done, total)}{/if}
    <button class="quiet" class:complete disabled={!ready || busy} onclick={openSelection} aria-keyshortcuts="S C M"
      aria-describedby={complete ? 'drills-complete' : undefined}>Selected <kbd aria-hidden="true">S</kbd></button>
    {#if complete}<span class="sr-only" id="drills-complete">Selected drills complete</span>{/if}
    <button class="quiet launch" aria-label="All algs" title="All algs" disabled={!ready || busy}
      aria-keyshortcuts={canGrade ? undefined : 'A'} onclick={openAlgs}>
      <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.35" aria-hidden="true">
        <rect x="1.5" y="1.5" width="13" height="13" rx="1.5"/><path d="M1.5 6h13M1.5 10.5h13M6 1.5v13"/>
      </svg>
      <span>All algs</span>
      <kbd aria-hidden="true" class:inactive={canGrade}>A</kbd>
    </button>
  </header>

  {#if ready && pair}
    <div class="stage">
      <div class="progress">
        <button class="arrow" aria-label="Previous card" title="Previous card (←)" aria-keyshortcuts="ArrowLeft"
          disabled={busy || !cursor} onclick={() => navigate(-1)}>
          <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M16 10H4m6-6-6 6 6 6" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" /></svg>
        </button>
        {#if past}
          <span>Rated {past.good ? 'Good' : 'Again'}</span>
          <button class="arrow forward" aria-label="Next card" title="Next card (→)" aria-keyshortcuts="ArrowRight Space"
            disabled={busy} onclick={() => navigate(1)}>
            <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M4 10h12m-6-6 6 6-6 6" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" /></svg>
          </button>
        {/if}
      </div>
      {#if !revealed}
        <button class="card front" aria-label={'Reveal ' + label(pair, settings)} aria-keyshortcuts="Space" onclick={() => revealed = true}>
          {label(pair, settings)}
        </button>
      {:else}
        <div class="card back" class:picking>
          <div class="answer">
            <strong>{label(pair, settings)}</strong>
          </div>
          {#if picking}
            <div class="columns"><span>#</span><span>Source</span><span>Commutator</span><span>Moves</span></div>
            <div class="options">
              {#each choices as [alg, moves, source], i}
                <button class="row press-row" class:chosen={preference && preference[0] === alg}
                  aria-keyshortcuts={i < 9 ? String(i + 1) : undefined}
                  disabled={busy} onclick={() => save({ preferred: alg })}>
                  <span class="number" class:pending={i === 0 && numberTimer !== undefined}>{i + 1}</span>
                  <span>{source}</span><code>{alg}</code><span>{moves}</span>
                </button>
              {/each}
            </div>
          {:else if preference}
            <code class="preferred">{preference[0]}</code>
            {#if base}<div class="base">{base.setup} → {label(base.target, settings)}</div>{/if}
            <div class="meta">{preference[1]} moves · {preference[2]}</div>
          {/if}
          <div class="links">
            <a href={blddb(pair)} target="_blank" rel="noreferrer">BLDDB ↗</a>
            <a href={sheet} target="_blank" rel="noreferrer">J Perm ↗</a>
            <a href={jackSheet(pair)} target="_blank" rel="noreferrer">Jack Cai ↗</a>
            {#if preference}
              <button disabled={busy} onclick={() => { cancelNumber(); changing = !changing; }}>{changing ? 'Cancel' : 'Change'}</button>
            {/if}
          </div>
        </div>
      {/if}
      <div class="actions">
        {#if revealed && later}
          <button class="quiet primary" aria-keyshortcuts="Space ArrowRight" disabled={busy} onclick={defer}>Later <kbd>Space</kbd></button>
        {:else if revealed}
          <button class="quiet" aria-keyshortcuts="A" disabled={busy} onclick={() => grade(false)}>Again <kbd>A</kbd></button>
          <button class="quiet primary" aria-keyshortcuts={past ? 'G' : 'G ArrowRight Space'} disabled={busy} onclick={() => grade(true)}>Good <kbd>G</kbd></button>
        {/if}
      </div>
    </div>
  {:else if ready}
    <button class="quiet" onclick={openSelection}>Choose comms</button>
  {/if}
  {#if error}<p role="alert">{error}</p>{/if}
</section>
{#if ready}
  <AlgSheet bind:this={algSheet} {cards} {settings} />
{/if}
{#snippet tally(count: number, total: number)}
  {@const finished = total > 0 && count === total}
  <span class="count" class:complete={finished}>{count} / {total}{#if finished}<span class="sr-only"> complete</span>{/if}</span>
{/snippet}
<dialog bind:this={dialog} aria-label="Selected" onclose={() => trainer?.focus({ preventScroll: true })}>
  <div class="heading"><h2>Selected</h2><button aria-label="Close selection" onclick={() => dialog.close()}>×</button></div>
  <div class="scroll" bind:this={scroll}>
    {#each lessons as m, i}
      {@const count = progress(m, cards)}
      {@const checked = m.drills.filter(d => draft.includes(d.name)).length}
      {@const open = expanded.includes(m.name)}
      <div class="lesson">
        <input type="checkbox" aria-label={m.name} disabled={!m.pairs.length}
          checked={checked > 0 && checked === m.drills.length} indeterminate={checked > 0 && checked < m.drills.length}
          onchange={e => toggleLesson(m, e.currentTarget.checked)} />
        <button class="press-row" aria-expanded={open} aria-controls={'drills-' + i} disabled={!m.pairs.length}
          onclick={() => expanded = open ? expanded.filter(name => name !== m.name) : [...expanded, m.name]}>
          {m.name}
          {@render tally(count, m.pairs.length)}
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="m6 3 5 5-5 5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" /></svg>
        </button>
      </div>
      <div id={'drills-' + i} hidden={!open}>
        {#each m.drills as drill}
          {@const done = progress(drill, cards)}
          <label class="press-row">
            <input type="checkbox" value={drill.name} bind:group={draft} />
            <code>{drill.pairs.map(p => label(p, settings)).join(' ')}</code>
            {@render tally(done, drill.pairs.length)}
          </label>
        {/each}
      </div>
    {/each}
  </div>
  <div class="controls">
    <button class="quiet" onclick={() => draft = draft.length ? [] : lessons.flatMap(m => m.drills.map(d => d.name))}>{draft.length ? 'Clear' : 'Select all'}</button>
    <button class="quiet primary" disabled={!selection.length} onclick={practice}>Practice selected</button>
  </div>
</dialog>

<style>
  section { max-width:850px; height:100dvh; margin:auto; display:flex; flex-direction:column; padding:72px 24px max(18px,env(safe-area-inset-bottom)); }
  section:focus { outline:none; }
  header, .heading, .progress, .links, .actions, .actions button, label { display:flex; align-items:center; }
  header, .heading, .progress { justify-content:space-between; }
  header, header button, .actions button, label { gap:8px; }
  header button { display:flex; align-items:center; }
  kbd.inactive { visibility:hidden; }
  @media(max-width:550px) {
    header .launch { width:40px; padding:0; flex:none; justify-content:center; }
    .launch span { display:none; }
  }
  header .count { font-size:14px; }
  h1, h2 { font-size:18px; margin:0; }
  h1 span { margin-left:6px; font-weight:400; }
  h1 span, .progress, .meta, label { color:var(--muted); font-size:14px; }
  .stage { flex:1; min-height:0; width:min(100%,620px); margin:auto; display:flex; flex-direction:column; justify-content:center; gap:14px; padding:16px 0; }
  .progress { gap:8px; margin:-8px 0; }
  .arrow { flex:none; width:44px; margin-left:-12px; border:0; background:transparent; color:var(--accent); display:grid; place-items:center; border-radius:5px; }
  .arrow.forward { margin:0 -12px 0 0; }
  @media (hover:hover) { .arrow:enabled:hover { background:var(--accent-soft); } }
  .card { width:100%; height:min(61dvh,550px); min-height:130px; border-radius:10px; background:var(--surface); border:1px solid var(--line); box-shadow:0 3px 14px #17261b08; }
  .front { font-size:min(30vw,22dvh,136px); font-weight:700; letter-spacing:.04em; padding-left:.04em; user-select:none; }
  .back { display:flex; flex-direction:column; align-items:center; justify-content:center; overflow:auto; text-align:center; padding:16px; }
  .answer strong { display:block; font-size:36px; margin-bottom:4px; }
  .preferred { font:700 clamp(20px,4vmin,30px)/1.35 var(--font-mono); padding:24px 0 12px; color:var(--accent); text-wrap:balance; }
  .base { font:16px var(--font-mono); margin-bottom:12px; }
  .picking { justify-content:flex-start; padding:0; }
  .picking .answer { padding:18px 0 12px; }
  .columns, .row { display:grid; grid-template-columns:24px 166px 1fr 48px; gap:12px; align-items:center; text-align:left; width:100%; padding:10px 18px; font-size:13px; color:var(--muted); }
  .columns span:first-child, .number { text-align:center; font-variant-numeric:tabular-nums; }
  .number.pending { background:var(--accent); color:var(--surface); }
  .columns { background:var(--subtle); }
  .columns span:last-child, .row span:last-child { text-align:right; }
  .row { border:0; border-bottom:1px solid var(--line); background:transparent; min-height:50px; }
  .row code { font:600 16px/1.4 var(--font-mono); color:var(--ink); }
  .row.chosen { background:var(--accent-soft); }
  @media (hover:hover) { .row:hover { background:var(--accent-soft); } }
  .row:focus-visible { outline-offset:-3px; }
  .options { width:100%; min-height:60px; overflow:auto; overscroll-behavior:contain; }
  .links { gap:18px; margin-top:12px; }
  .picking .links { margin-top:auto; }
  a, .links button, .heading button { text-decoration:none; background:none; border:0; padding:0; color:var(--accent); font-size:14px; display:grid; align-items:center; min-height:44px; }
  @media (hover:hover) { a:hover, .links button:hover { text-decoration:underline; } }
  .actions { gap:12px; height:48px; flex:none; width:min(100%,360px); margin:0 auto; }
  .actions button { flex:1; justify-content:center; font-size:16px; }
  kbd { display:none; font:12px var(--font); color:var(--muted); border:1px solid var(--line); border-radius:3px; padding:1px 4px; }
  .primary kbd { color:inherit; border-color:#ffffff80; }
  @media (min-width:768px) and (pointer:fine) {
    kbd { display:block; }
    .number { border:1px solid var(--line); border-radius:3px; padding:2px 0; font-size:12px; }
  }
  .primary { background:var(--accent); color:var(--surface); border-color:var(--accent); }
  @media (hover:hover) { .primary:hover { background:#113c2d; } }
  .quiet.complete { color:var(--accent); background:var(--accent-soft); border-color:#c4ddcc; }
  @media (hover:hover) { .quiet.complete:hover { border-color:var(--accent); } }
  p { color:var(--error); }
  dialog { color:var(--ink); width:min(520px,94vw); height:min(760px,100dvh - 36px); background:var(--surface); border:1px solid var(--line); border-radius:10px; padding:14px 22px 22px; }
  dialog::backdrop { background:#17261b30; }
  dialog[open] { display:grid; gap:8px; grid-template-rows:auto minmax(0,1fr) auto; }
  .scroll { overflow:auto; scrollbar-gutter:stable; overscroll-behavior:contain; padding:0 6px; margin:0 -6px; }
  .lesson, .lesson button { display:flex; align-items:center; gap:10px; }
  .lesson button { flex:1; padding:0; background:none; border:0; font-size:15px; text-align:left; min-height:46px; }
  .lesson button[aria-expanded=true] svg { transform:rotate(90deg); }
  .lesson svg { flex:none; color:var(--muted); }
  label { cursor:pointer; min-height:44px; padding:6px 26px; border-radius:5px; }
  label:has(:checked) { background:var(--subtle); }
  label code { font:600 14px/1.5 var(--font-mono); color:var(--ink); text-wrap:balance; }
  label:has(:checked) code { color:var(--accent); }
  @media(max-width:430px) {
    dialog { padding:10px 14px 14px; }
    label { padding-inline:18px 6px; }
    label code { font-size:13px; }
  }
  .count { margin-left:auto; padding:4px 7px; border-radius:5px; color:var(--muted); font-variant-numeric:tabular-nums; font-size:13px; white-space:nowrap; }
  .count.complete { color:var(--accent); background:#e2f2e7; }
  dialog input { flex:none; width:17px; height:17px; min-height:0; margin:0; accent-color:var(--accent); cursor:pointer; }
  .heading button { font-size:24px; width:44px; margin-right:-10px; }
  .controls { display:grid; grid-template-columns:1fr 1fr; gap:12px; }
  .controls button { padding-inline:6px; }
  @media(max-width:767px), (max-height:650px) {
    section { padding:max(12px,env(safe-area-inset-top)) 16px max(12px,env(safe-area-inset-bottom)); }
    header { padding-left:52px; }
    .stage { padding:8px 0 0; gap:10px; }
    .card { height:min(70dvh,550px); }
    .picking .answer { padding:10px 0; }
    .answer strong { font-size:28px; }
    .columns, .row { grid-template-columns:20px minmax(0,1fr) 38px; font-size:12px; gap:3px 8px; padding:9px 10px; }
    .columns span:nth-child(2) { display:none; }
    .row span:nth-child(2) { grid-row:2; grid-column:2; }
    .row code { font-size:14px; }
    .links { gap:12px; }
    a, .links button { font-size:13px; }
  }
  @media(max-height:490px) {
    section { min-height:375px; }
  }
  @media(max-width:360px) {
    header { gap:4px; }
    header button { padding-inline:10px; }
    h1 span { margin-left:0; }
  }
</style>

<script lang="ts">
  import { parseTypedTime } from '../lib/typed-time';
  import { mobileControls } from '../lib/mobile';
  import { isEditing } from '../lib/shortcuts';

  let { active, available, format, save }: {
    active: boolean; available: boolean; format: (ms: number) => string; save: (ms: number) => boolean;
  } = $props();
  let field = $state<HTMLInputElement>();
  let value = $state('');
  let invalid = $state(false);
  const ms = $derived(parseTypedTime(value));
  $effect(() => { if (active && field) field.focus({ preventScroll:true }); });

  function shortcut(e: KeyboardEvent) {
    if (!active || e.defaultPrevented || e.repeat || e.isComposing || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey
      || isEditing(e.target) || e.key.toLowerCase() !== 't') return;
    e.preventDefault(); field?.focus(); field?.select();
  }
  let leavingField = false;

  function commit() {
    if (!active || !available) return;
    if (ms === undefined) { invalid = !!value; return; }
    if (!save(ms)) return;
    value = '';
  }
  function submit(e: Event) {
    e.preventDefault();
    commit();
    field?.focus({ preventScroll:true });
  }
  function keypadDismissed(e: FocusEvent) {
    // iOS's numeric accessory ends editing without sending Enter. A tap on the
    // page, tab navigation, or leaving the browser should preserve the draft.
    if (!mobileControls.current || leavingField || e.relatedTarget || !value) return;
    const draft = value;
    setTimeout(() => {
      if (field?.isConnected && value === draft && !leavingField && document.hasFocus()
        && !document.hidden && document.activeElement === document.body) commit();
    }, 0);
  }
</script>
<svelte:window onkeydown={shortcut} onpointerdowncapture={e => { leavingField = e.target !== field; }} />
<form onsubmit={submit}>
  <div class="entry">
    <input data-time-input bind:this={field} bind:value={value} aria-label="Solve time" aria-keyshortcuts="T"
      aria-invalid={invalid} inputmode="numeric" enterkeyhint="enter" autocomplete="off" spellcheck={false}
      onbeforeinput={e => { if (!e.isComposing && (e.inputType === 'insertLineBreak' || e.inputType === 'insertParagraph')) submit(e); }}
      oninput={() => { invalid = false; leavingField = false; }}
      onfocus={e => { leavingField = false; e.currentTarget.select(); }}
      onblur={keypadDismissed}
      onkeydown={e => {
        if (e.isComposing) return;
        leavingField = e.key === 'Tab' || e.key === 'Escape' || e.metaKey || e.ctrlKey || e.altKey;
        if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); e.currentTarget.closest('main')?.focus(); }
        if (e.key === 'Enter') { if (e.repeat) e.preventDefault(); else submit(e); }
      }} />
    <kbd aria-hidden="true">T</kbd>
    <button type="submit" aria-label="Save solve time" disabled={!available || !value}
      onpointerdown={e => e.preventDefault()}>↵</button>
  </div>
  <div class="feedback">
    {#if invalid}<span role="alert">Enter a time like 891 or 1:23.45.</span>
    {:else if ms !== undefined}{format(ms)}{/if}
  </div>
</form>
<style>
  form { width:min(100%, 330px); margin:32px auto 0; }
  .entry { position:relative; }
  input { width:100%; text-align:center; font:700 clamp(32px,6vw,56px)/1.25 var(--font);
    font-variant-numeric:tabular-nums; border-radius:6px; }
  button { position:absolute; right:4px; top:50%; transform:translateY(-50%); min-width:44px; border:0; background:transparent; color:var(--accent); font-size:22px; }
  .feedback { min-height:24px; margin-top:8px; color:var(--muted); font-variant-numeric:tabular-nums; }
  kbd { display:none; position:absolute; left:12px; top:50%; transform:translateY(-50%); pointer-events:none;
    font:12px var(--font); border:1px solid var(--line); padding:1px 4px; border-radius:3px; color:var(--muted); }
  [role="alert"] { color:var(--error); }
  @media (min-width:768px) and (pointer:fine) { button { display:none; } input:not(:focus) { padding-inline:36px; } input:not(:focus) + kbd { display:block; } }
  @media (max-width:767px), (pointer:coarse) { input { padding-inline:46px; } }
</style>

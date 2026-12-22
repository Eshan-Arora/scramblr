<script lang="ts">
  import { onMount } from 'svelte';
  import { account, authRequest, authenticate, signOut, sync } from '../lib/account.svelte';
  import { offline } from '../lib/offline.svelte';
  import { guest } from '../lib/storage';
  let { promptSignIn, onclose }: { promptSignIn: boolean; onclose: () => void } = $props();
  type Mode = 'link' | 'password' | 'create' | 'forgot' | 'reset' | 'sent';
  const params = new URLSearchParams(location.search);
  let mode = $state<Mode>(params.has('token') ? 'reset' : 'link');
  let email = $state(''),
    password = $state(''),
    busy = $state(false),
    error = $state(''),
    notice = $state('');
  const titles = {
    link: 'Sign in',
    password: 'Sign in',
    create: 'Create an account',
    forgot: 'Reset password',
    reset: 'Choose a new password',
    sent: 'Check your email',
  };
  const actions = {
    link: 'Email me a sign-in link',
    password: 'Sign in',
    create: 'Create account',
    forgot: 'Send reset link',
    reset: 'Save password',
    sent: '',
  };
  let reauth = $state(false);
  const signedIn = $derived(account.owner !== guest && mode !== 'reset' && !reauth);
  let dialog: HTMLDialogElement;
  onMount(() => {
    if (promptSignIn && mode !== 'reset') { reauth = true; email = account.email; }
    dialog.showModal();
    if (params.has('error')) error = 'This link has expired or was already used. Request a new one.';
  });
  function close() {
    dialog.close();
    account.dialog = false;
    onclose();
    if (params.has('token') || params.has('error'))
      history.replaceState(null, '', location.pathname + location.hash);
  }
  function select(next: Mode) {
    mode = next;
    error = '';
    password = '';
  }
  async function submit(e: SubmitEvent) {
    e.preventDefault();
    if (busy) return;
    error = '';
    busy = true;
    const callbackURL = location.origin + '/#settings';
    try {
      if (mode === 'password') {
        await authRequest('sign-in/email', { email, password, callbackURL });
        if (!(await authenticate())) throw new Error();
        close();
        return;
      }
      if (mode === 'reset') {
        await authRequest('reset-password', { newPassword: password, token: params.get('token') });
        history.replaceState(null, '', location.pathname + location.hash);
        notice = 'Password saved. Sign in with your new password.';
        select('password');
        return;
      }
      if (mode === 'link')
        await authRequest('sign-in/magic-link', {
          email,
          callbackURL,
          errorCallbackURL: location.origin + '/?error=link#settings',
        });
      if (mode === 'create')
        await authRequest('sign-up/email', { email, name: email.split('@')[0], password, callbackURL });
      if (mode === 'forgot')
        await authRequest('request-password-reset', {
          email,
          redirectTo: location.origin + '/?reset=1#settings',
        });
      notice =
        mode === 'link'
          ? 'Open the sign-in link on this device.'
          : mode === 'create'
            ? 'Open the verification link to finish creating your account.'
            : 'If your email has an account, you’ll receive a password reset link.';
      select('sent');
    } catch {
      error =
        mode === 'password'
          ? 'Couldn’t sign in. Check your email and password, or request a sign-in link.'
          : 'Couldn’t complete this request. Check your connection and try again.';
    } finally {
      busy = false;
    }
  }
  async function leave() {
    busy = true;
    try {
      await signOut();
      close();
    } catch {
      error = 'Couldn’t sign out on this device. Try again.';
    } finally {
      busy = false;
    }
  }
</script>

<dialog bind:this={dialog} oncancel={close} aria-labelledby="account-title">
  <header>
    <h2 id="account-title">{signedIn ? 'Account' : titles[mode]}</h2>
    <button class="close" aria-label="Close account" onclick={close}>×</button>
  </header>
  {#if signedIn}
    <p>{account.email}</p>
    <p role="status">{account.needsSignIn ? 'Sign in again to sync.' : account.status}</p>
    <div class="actions">
      {#if account.needsSignIn}
        <button class="primary" onclick={() => { reauth = true; email = account.email; }}>Sign in again</button>
      {:else}
        <button class="primary" onclick={() => void sync()}>Sync now</button>
      {/if}
      <button class="link sign-out" disabled={busy} onclick={leave}>Sign out</button>
    </div>
  {:else if mode === 'sent'}
    <p role="status">{notice}</p>
    <p class="hint">{email}</p>
    <button class="primary" onclick={close}>Done</button>
    <button
      class="link"
      onclick={() => {
        notice = '';
        select('link');
      }}>Back to sign in</button
    >
  {:else}
    {#if notice}<p role="status">{notice}</p>{/if}
    <form onsubmit={submit}>
      {#if mode !== 'reset'}<label
          >Email<input type="email" autocomplete="email" required bind:value={email} /></label
        >{/if}
      {#if ['password', 'reset', 'create'].includes(mode)}<label
          >{mode === 'reset' ? 'New password' : 'Password'}<input
            type="password"
            autocomplete={mode === 'password' ? 'current-password' : 'new-password'}
            minlength={mode === 'password' ? 1 : 8}
            required
            bind:value={password}
          /></label
        >{/if}
      <button class="primary" disabled={busy}>{actions[mode]}</button>
    </form>
    {#if mode === 'link'}<button class="link" onclick={() => select('password')}>Use password</button>
    {:else if mode === 'password'}<button class="link" onclick={() => select('link')}
        >Use an email link</button
      ><button class="link" onclick={() => select('forgot')}>Forgot password?</button>{/if}
    {#if mode === 'link' || mode === 'password'}<button class="link" onclick={() => select('create')}
        >Create an account</button
      >
    {:else}<button class="link" onclick={() => select('link')}>Back to sign in</button>{/if}
  {/if}
  {#if offline.status}<p class="hint" role="status">{offline.status}</p>{/if}
  {#if error}<p class="error" role="alert">{error}</p>{/if}
</dialog>

<style>
  dialog {
    width: min(370px, calc(100% - 28px));
    max-height: 85dvh;
    overflow: auto;
    padding: 24px;
    border: 1px solid var(--line);
    border-radius: 12px;
    color: var(--ink);
    background: var(--surface);
    box-shadow: 0 12px 50px #0002;
  }
  dialog::backdrop {
    background: #0005;
  }
  header {
    display: flex;
    align-items: center;
    justify-content: space-between;
  }
  h2 {
    font-size: 21px;
    margin: 0;
  }
  .close,
  .link {
    background: transparent;
    border: 0;
  }
  .close {
    font-size: 23px;
    width: 40px;
    height: 40px;
  }
  .link {
    display: block;
    color: var(--accent);
    padding: 10px 0;
    min-height: 40px;
  }
  .actions { display:flex; justify-content:space-between; align-items:center; gap:16px; }
  .sign-out { color:var(--error); padding-inline:8px; }
  form,
  label {
    display: grid;
    gap: 8px;
  }
  form {
    margin: 16px 0 5px;
    gap: 14px;
  }
  label {
    font-size: 14px;
  }
  input {
    font: inherit;
    font-size: 16px;
    padding: 10px;
    border: 1px solid var(--line);
    border-radius: 5px;
    background: var(--surface);
    color: inherit;
    min-width: 0;
  }
  .primary {
    background: var(--accent);
    color: white;
    border: 0;
    border-radius: 5px;
    padding: 12px;
    font-weight: 600;
  }
  .hint {
    color: var(--muted);
    font-size: 14px;
  }
  .error {
    color: var(--error);
    font-size: 14px;
  }
</style>

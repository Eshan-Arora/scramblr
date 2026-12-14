import { ImageQuotaError, syncImages } from './pair-images';
import Dexie, { liveQuery } from 'dexie';
import { applyPage, claim, db, getMeta, guest, id, migrate, setMeta } from './storage';

export const account = $state({
  owner: guest,
  email: '',
  ready: false,
  dialog: false,
  guestSolve: false,
  dismissed: false,
  downloading: false,
  needsSignIn: false,
  expiryDismissed: false,
  status: '',
  error: '',
});
async function request(path: string, payload?: object) {
  const res = await fetch('/api/auth/' + path, {
    method: payload ? 'POST' : 'GET',
    cache: 'no-store',
    headers: payload ? { 'Content-Type': 'application/json' } : undefined,
    body: payload ? JSON.stringify(payload) : undefined,
  });
  if (!res.ok) throw new Error('Account request failed');
  return res.json();
}
// HttpOnly cookies can only be revoked online. Hide account data immediately,
// then revoke the old session before the next account request.
let revocation: Promise<void> | undefined;
function flushSignOut(): Promise<void> {
  return (revocation ??= (async () => {
    const oldSession = await getMeta('revoke');
    if (!oldSession) return;
    const current = await request('get-session');
    if (current?.session?.id === oldSession) await request('sign-out', {});
    await db.transaction('rw', db.meta, async () => {
      if ((await getMeta('revoke')) === oldSession) await setMeta('revoke', '');
    });
  })().finally(() => {
    revocation = undefined;
  }));
}
export async function authRequest(path: string, payload?: object) {
  await flushSignOut();
  return request(path, payload);
}
export async function authenticate() {
  const signOutVersion = await getMeta('last-sign-out');
  const session = await authRequest('get-session');
  if (session?.user?.emailVerified && !(await getMeta('revoke'))) {
    if (!(await claim(session.user.id, session.user.email, session.session.id, signOutVersion))) return false;
    void sync();
    return true;
  }
  return false;
}
export async function signOut() {
  await db.transaction('rw', db.meta, async () => {
    await setMeta('last-sign-out', id());
    await setMeta('revoke', (await getMeta('session-id')) ?? '');
    await setMeta('identity', guest);
    await setMeta('email', '');
  });
  void flushSignOut().catch(() => {});
}
export async function dismissBanner() {
  account.dismissed = true;
  await setMeta('dismissed', '1');
}
let running = false,
  again = false;
let timer: ReturnType<typeof setTimeout>;
export async function sync() {
  if (running) {
    again = true;
    return;
  }
  const owner = account.owner;
  if (owner === guest) return;
  running = true;
  account.status = 'Syncing…';
  async function transfer() {
    const headers = { 'X-Scramblr-Owner': owner, 'Content-Type': 'application/json' };
    do {
      again = false;
      for (;;) {
        const batch = await db.queue
          .where('[owner+seq]')
          .between([owner, 0], [owner, Dexie.maxKey])
          .limit(256)
          .toArray();
        if (!batch.length || owner !== account.owner) break;
        const res = await fetch('/api/sync', { method: 'POST', headers, body: JSON.stringify(batch) });
        if (!res.ok) throw new Error(String(res.status));
        await db.queue.bulkDelete(batch.map((c) => c.seq!));
      }
      let more = true;
      while (more && owner === account.owner) {
        const cursor = (await getMeta(owner + '.cursor')) ?? '[0,"",""]';
        const res = await fetch('/api/sync?after=' + encodeURIComponent(cursor), {
          headers,
          cache: 'no-store',
        });
        if (!res.ok) throw new Error(String(res.status));
        const page = await res.json();
        if (page.more && account.owner === owner) account.downloading = true;
        if (page.rows.length) await applyPage(owner, page.rows, page.cursor, cursor);
        more = page.more;
      }
      if (!again) await syncImages(owner, () => owner === account.owner && !again);
    } while (again && owner === account.owner);
  }
  try {
    if (navigator.locks) await navigator.locks.request('scramblr-sync-' + owner, transfer);
    else await transfer();
    if (owner === account.owner) {
      account.needsSignIn = false;
      account.expiryDismissed = false;
      account.status = 'Sync up to date';
    }
  } catch (error) {
    if (owner === account.owner) {
      if (error instanceof Error && ['401', '409'].includes(error.message)) account.needsSignIn = true;
      account.status = error instanceof ImageQuotaError
        ? error.message + ' Images saved on this device.'
        : 'Saved on this device. Sync will retry.';
    }
    clearTimeout(timer);
    timer = setTimeout(() => void sync(), error instanceof ImageQuotaError ? 3600000 : 30000);
  } finally {
    account.downloading = false;
    running = false;
    if (owner !== account.owner) void sync();
  }
}
export async function initialize() {
  await migrate();
  account.dismissed = !!(await getMeta('dismissed'));
  account.guestSolve = !!(await getMeta('guest-solve'));
  const readIdentity = async () => ({
    owner: (await getMeta('identity')) ?? guest,
    email: (await getMeta('email')) ?? '',
  });
  Object.assign(account, await readIdentity(), { ready: true });
  liveQuery(readIdentity).subscribe((user) => {
    if (account.owner !== user.owner) {
      account.guestSolve = false;
      account.needsSignIn = false;
      account.expiryDismissed = false;
      account.status = '';
    }
    Object.assign(account, user);
    void sync();
  });
  const wake = () => void sync();
  window.addEventListener('online', () => {
    void flushSignOut().catch(() => {});
    wake();
  });
  window.addEventListener('focus', wake);
  window.addEventListener('scramblr-write', wake);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) wake();
  });
  void authenticate().catch(() => {});
}

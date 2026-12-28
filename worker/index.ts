import { betterAuth } from 'better-auth';
import { magicLink } from 'better-auth/plugins';
import { sendEmail, type MailConfig } from './email';
import { defaults, normalizeSettings } from '../src/lib/settings';
import { pairImages } from './pair-images';
import { validPairChange } from '../src/lib/letter-pairs';
import { validCommChange } from '../src/lib/comm-card';
import { validFocusChange } from '../src/lib/comm-focus';
import { events } from '../src/lib/events';
type Env = MailConfig & { DB: D1Database; PAIR_IMAGES: R2Bucket; ASSETS: Fetcher; BETTER_AUTH_SECRET: string };
function auth(env: Env) {
  const send = (to: string, url: string, kind: Parameters<typeof sendEmail>[3]) =>
    sendEmail(env, to, url, kind);
  return betterAuth({
    baseURL: env.APP_ORIGIN,
    secret: env.BETTER_AUTH_SECRET,
    database: env.DB,
    emailAndPassword: {
      enabled: true,
      requireEmailVerification: true,
      sendResetPassword: ({ user, url }) => send(user.email, url, 'reset'),
    },
    emailVerification: {
      sendOnSignUp: true,
      autoSignInAfterVerification: true,
      sendVerificationEmail: ({ user, url }) => send(user.email, url, 'verify'),
    },
    plugins: [magicLink({ sendMagicLink: ({ email, url }) => send(email, url, 'link') })],
    // Better Auth requires a finite expiry. Renew long-lived sessions on active devices.
    session: { expiresIn: 400 * 24 * 60 * 60, updateAge: 24 * 60 * 60 },
    rateLimit: { enabled: true, storage: 'database' },
  });
}
const json = (data: unknown, status = 200) =>
  Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } });
const identifier = (v: unknown) => typeof v === 'string' && /^[\w-]{1,128}$/.test(v);
const event = (v: unknown) => events.some((e) => e.id === v);
function valid(c: any) {
  if (!c || !identifier(c.op) || !identifier(c.entity) || !['session', 'solve', 'settings', 'pair', 'comm', 'focus'].includes(c.kind))
    return false;
  const p = c.payload;
  if (!p || typeof p !== 'object' || Array.isArray(p)) return false;
  if (c.kind === 'pair') return validPairChange(c.entity, c.action, p);
  if (c.kind === 'comm') return validCommChange(c.entity, c.action, p);
  if (c.kind === 'focus') return validFocusChange(c.entity, c.action, p);
  if (c.kind === 'settings') {
    if (c.entity !== 'preferences' || !['create', 'edit'].includes(c.action)) return false;
    const normalized = normalizeSettings({ ...defaults, ...p });
    return Object.keys(p).every(
      (k) =>
        Object.hasOwn(defaults, k) &&
        JSON.stringify(p[k]) === JSON.stringify(normalized[k as keyof typeof defaults]),
    );
  }
  if (c.action === 'delete') return true;
  if (c.action === 'edit')
    return c.kind === 'solve'
      ? Object.keys(p).length === 1 && [null, '+2', 'DNF'].includes(p.penalty)
      : Object.keys(p).length > 0 &&
          Object.entries(p).every(([k, v]) =>
            k === 'name'
              ? typeof v === 'string' && v.length > 0
              : k === 'position'
                ? Number.isFinite(v)
                : k === 'eventId' && event(v),
          );
  if (c.action !== 'create' || p.id !== c.entity || !event(p.eventId)) return false;
  return c.kind === 'session'
    ? typeof p.name === 'string' && !!p.name.trim() && Number.isFinite(p.position) && Number.isFinite(p.used)
    : identifier(p.sessionId) &&
        Number.isFinite(p.at) &&
        Number.isFinite(p.timeMs) &&
        p.timeMs >= 0 &&
        typeof p.scramble === 'string' &&
        [undefined, null, '+2', 'DNF'].includes(p.penalty);
}
export default {
  async fetch(req: Request, env: Env) {
    const url = new URL(req.url);
    if (!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(req);
    const api = auth(env);
    if (url.pathname.startsWith('/api/auth/')) return api.handler(req);
    const images = url.pathname === '/api/pair-images' || url.pathname.startsWith('/api/pair-images/');
    if (!images && url.pathname !== '/api/sync') return json({}, 404);
    const { headers, response: session } = await api.api.getSession({ headers: req.headers, returnHeaders: true });
    function syncResponse(data: unknown, status = 200) {
      const result = json(data, status);
      for (const cookie of headers.getSetCookie()) result.headers.append('Set-Cookie', cookie);
      return result;
    }
    if (!session?.user.emailVerified) return syncResponse({}, 401);
    const owner = session.user.id;
    if (req.headers.get('X-Scramblr-Owner') !== owner) return syncResponse({}, 409);
    if (images) {
      const response = await pairImages(req, env, owner);
      for (const cookie of headers.getSetCookie()) response.headers.append('Set-Cookie', cookie);
      return response;
    }
    if (req.method === 'POST') {
      if (req.headers.get('Origin') !== env.APP_ORIGIN) return syncResponse({}, 403);
      const body = await req.text();
      if (body.length > 1024 * 1024) return syncResponse({}, 413);
      let changes;
      try {
        changes = JSON.parse(body);
      } catch {
        return syncResponse({}, 400);
      }
      if (!Array.isArray(changes) || !changes.length || changes.length > 256 || !changes.every(valid))
        return syncResponse({}, 400);
      await env.DB.prepare(
        `INSERT OR IGNORE INTO receipts(owner,op,kind,entity,action,payload)
      SELECT ?,json_extract(value,'$.op'),json_extract(value,'$.kind'),json_extract(value,'$.entity'),
      json_extract(value,'$.action'),json_extract(value,'$.payload') FROM json_each(?)`,
      )
        .bind(owner, JSON.stringify(changes))
        .run();
      return syncResponse({ ok: true });
    }
    if (req.method !== 'GET') return syncResponse({}, 405);
    let cursor;
    try {
      cursor = JSON.parse(url.searchParams.get('after') || '[0,"",""]');
    } catch {
      return syncResponse({}, 400);
    }
    if (
      !Array.isArray(cursor) ||
      cursor.length !== 3 ||
      !Number.isSafeInteger(cursor[0]) ||
      typeof cursor[1] !== 'string' ||
      typeof cursor[2] !== 'string'
    )
      return syncResponse({}, 400);
    const { results } = await env.DB.prepare(
      'SELECT kind,entity,body,deleted,revision FROM records WHERE owner=? AND (revision,kind,entity)>(?,?,?) ORDER BY revision,kind,entity LIMIT 256',
    )
      .bind(owner, ...cursor)
      .all();
    const last = results.at(-1);
    return syncResponse({
      rows: results,
      cursor: JSON.stringify(last ? [last.revision, last.kind, last.entity] : cursor),
      more: results.length === 256,
    });
  },
};

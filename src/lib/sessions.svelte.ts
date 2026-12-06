import { savedEvent, timerEvents } from './events';

export type Session = { id: string; name: string; eventId: string; used: number; position: number };
export type Penalty = '+2' | 'DNF';
export type Solve = { id: string; sessionId: string; timeMs: number; scramble: string; eventId: string; at: number; penalty?: Penalty };
const prefix = 'scramblr.sessions.v1.';
const sessionKey = prefix + 'session.';
const solveKey = prefix + 'solve.';

function newRecordId() {
  // Wi-Fi previews over HTTP have getRandomValues but lack randomUUID.
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
}

export class Sessions {
  rows = $state<Session[]>([]);
  solves = $state.raw<Solve[]>([]);
  activeId = $state('');
  active = $derived(this.rows.find(row => row.id === this.activeId)!);
  event = $derived(timerEvents.find(event => event.id === this.active.eventId)!);
  saveFailed = $state(false);

  constructor() {
    let last = '';
    try {
      const solves: Solve[] = [];
      for (const key of Object.keys(localStorage)) {
        if (!key.startsWith(sessionKey) && !key.startsWith(solveKey)) continue;
        const record = JSON.parse(localStorage.getItem(key)!);
        if (key.startsWith(solveKey)) solves.push(record);
        else this.rows.push(record);
      }
      // Older sessions used most-recent-first order, with names breaking ties.
      const names = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });
      this.rows.sort((a, b) => {
        const aPlaced = Number.isFinite(a.position);
        const bPlaced = Number.isFinite(b.position);
        if (aPlaced !== bPlaced) return aPlaced ? -1 : 1;
        return (aPlaced ? a.position - b.position : 0) || b.used - a.used
          || names.compare(a.name, b.name) || a.id.localeCompare(b.id);
      });
      let nextPosition = 0;
      for (const session of this.rows) {
        if (!Number.isFinite(session.position)) {
          session.position = nextPosition;
          this.save(session);
        }
        nextPosition = session.position + 1;
      }
      this.solves = solves;
      last = localStorage.getItem(prefix + 'active') ?? '';
    } catch { this.saveFailed = true; }
    if (!this.rows.length) this.create('Session 1', savedEvent('timer').id);
    else this.activeId = this.rows.find(row => row.id === last)?.id ?? this.rows[0].id;
  }

  private write(key: string, value: string) {
    try { localStorage.setItem(key, value); } catch { this.saveFailed = true; }
  }
  private save(session: Session) { this.write(sessionKey + session.id, JSON.stringify(session)); }

  select(session: Session) {
    this.activeId = session.id;
    session.used = Date.now();
    this.save(session);
    this.write(prefix + 'active', session.id);
  }
  create(name: string, eventId: string) {
    const position = (this.rows.at(-1)?.position ?? -1) + 1;
    this.rows.push({ id: newRecordId(), name, eventId, used: Date.now(), position });
    this.select(this.rows[this.rows.length - 1]);
  }
  move(id: string, targetId: string) {
    const from = this.rows.findIndex(row => row.id === id);
    const to = this.rows.findIndex(row => row.id === targetId);
    if (from < 0 || to < 0 || from === to) return;
    const ordered = [...this.rows];
    const [session] = ordered.splice(from, 1);
    ordered.splice(to, 0, session);
    const before = ordered[to - 1]?.position;
    const after = ordered[to + 1]?.position;
    const position = before === undefined ? after! - 1 : after === undefined ? before + 1 : (before + after) / 2;
    if (position > (before ?? -Infinity) && position < (after ?? Infinity)) {
      session.position = position;
      this.save(session);
    } else {
      // Repeated drops into the same gap can exhaust floating-point precision.
      ordered.forEach((row, i) => { row.position = i; this.save(row); });
    }
    this.rows = ordered;
  }
  remove(session: Session) {
    try {
      localStorage.removeItem(sessionKey + session.id);
    } catch { this.saveFailed = true; return; }
    const remaining = this.rows.filter(row => row.id !== session.id);
    this.rows = remaining;
    if (session.id === this.activeId) {
      const next = remaining.reduce<Session | undefined>((latest, row) => !latest || row.used > latest.used ? row : latest, undefined);
      if (next) this.select(next);
      else this.create('Session 1', session.eventId);
    }
    this.solves = this.solves.filter(solve => {
      if (solve.sessionId !== session.id) return true;
      try { localStorage.removeItem(solveKey + solve.id); } catch { this.saveFailed = true; }
      return false;
    });
  }
  rename(session: Session, name: string) { session.name = name; this.save(session); }
  removeSolve(solve: Solve) {
    try { localStorage.removeItem(solveKey + solve.id); }
    catch { this.saveFailed = true; return false; }
    this.solves = this.solves.filter(row => row.id !== solve.id);
    return true;
  }
  setEvent(session: Session, id: string) { session.eventId = id; this.save(session); }
  setPenalty(solve: Solve, penalty: Penalty | undefined) {
    if (solve.penalty === penalty) return;
    const updated = { ...solve, penalty };
    this.write(solveKey + solve.id, JSON.stringify(updated));
    this.solves = this.solves.map(row => row.id === solve.id ? updated : row);
  }
  record(timeMs: number, scramble: string, eventId: string, penalty?: Penalty) {
    const solve: Solve = { id: newRecordId(), sessionId: this.activeId, timeMs, scramble, eventId, penalty, at: Date.now() };
    this.write(solveKey + solve.id, JSON.stringify(solve));
    this.solves = [...this.solves, solve];
    this.select(this.active);
    return solve.id;
  }
}

import { liveQuery } from 'dexie';
import { account } from './account.svelte';
import {
  byKind,
  solveCount,
  history,
  getMeta,
  setMeta,
  write,
  change,
  guest,
  id,
  type Change,
} from './storage';
import type { rollingAverages } from './session-stats';
import { savedEvent, timerEvents } from './events';

export type Session = { id: string; name: string; eventId: string; used: number; position: number };
export type Penalty = '+2' | 'DNF';
export type Solve = {
  id: string;
  sessionId: string;
  timeMs: number;
  scramble: string;
  eventId: string;
  at: number;
  penalty?: Penalty;
};
export class Sessions {
  private placeholder = {
    id: id(),
    name: 'Session 1',
    eventId: savedEvent('timer').id,
    used: Date.now(),
    position: 0,
  };
  rows = $state<Session[]>([]);
  solves = $state.raw<Solve[]>([]);
  counts = $state.raw(new Map<string, number>());
  averages = $state.raw<ReturnType<typeof rollingAverages>>([]);
  bestTime = $state<Solve>();
  activeId = $state('');
  limit = $state(100);
  active = $derived(this.rows.find((row) => row.id === this.activeId) ?? this.placeholder);
  event = $derived(timerEvents.find((event) => event.id === this.active.eventId) ?? savedEvent('timer'));
  saveFailed = $state(false);
  private readonly owner = account.owner;
  constructor() {
    this.rows = [this.placeholder];
    this.activeId = this.placeholder.id;
    $effect(() => {
      const sub = liveQuery(async () => {
        const rows = (await byKind(this.owner, 'session').toArray())
          .map((row) => row.body as Session)
          .sort((a, b) => a.position - b.position || a.id.localeCompare(b.id));
        for (const s of rows) {
          s.used = Math.max(s.used, Number((await getMeta(this.owner + '.used.' + s.id)) ?? 0));
        }
        return { rows, last: await getMeta(this.owner + '.active') };
      }).subscribe({
        next: ({ rows, last }) => {
          this.rows = rows.length ? rows : [this.placeholder];
          this.activeId =
            this.rows.find((s) => s.id === last)?.id ??
            this.rows.find((s) => s.id === this.activeId)?.id ??
            this.rows[0].id;
        },
        error: () => (this.saveFailed = true),
      });
      return () => sub.unsubscribe();
    });
    $effect(() => {
      const ids = this.rows.map((s) => s.id);
      const sub = liveQuery(async () => {
        const counts = new Map<string, number>();
        for (const id of ids) counts.set(id, await solveCount(this.owner, id));
        return counts;
      }).subscribe({ next: (counts) => (this.counts = counts), error: () => (this.saveFailed = true) });
      return () => sub.unsubscribe();
    });
    $effect(() => {
      const session = this.activeId,
        limit = this.limit;
      const sub = liveQuery(() => history(this.owner, session).limit(limit).toArray()).subscribe({
        next: (rows) => (this.solves = rows.map((r) => r.body as Solve)),
        error: () => (this.saveFailed = true),
      });
      return () => sub.unsubscribe();
    });
    $effect(() => {
      const session = this.activeId;
      if (account.downloading) return;
      let worker: Worker | undefined;
      let timeout: ReturnType<typeof setTimeout>;
      const sub = liveQuery(() => getMeta(this.owner + '.stats.' + session)).subscribe(() => {
        worker?.terminate();
        clearTimeout(timeout);
        timeout = setTimeout(() => {
          worker = new Worker(new URL('./history-stats.worker.ts', import.meta.url), { type: 'module' });
          worker.onmessage = ({ data }) => {
            this.averages = data.averages;
            this.bestTime = data.best;
            worker?.terminate();
          };
          worker.postMessage({ owner: this.owner, session });
        }, 100);
      });
      return () => {
        clearTimeout(timeout);
        worker?.terminate();
        sub.unsubscribe();
      };
    });
  }
  private persist(...changes: Change[]) {
    void write(this.owner, ...changes).catch(() => (this.saveFailed = true));
  }
  private save(s: Session, fields: Partial<Session>) {
    this.persist(change('session', s.id, 'create', s), change('session', s.id, 'edit', fields));
  }
  select(s: Session) {
    this.activeId = s.id;
    this.limit = 100;
    void setMeta(this.owner + '.used.' + s.id, String(Date.now())).catch(() => (this.saveFailed = true));
    void setMeta(this.owner + '.active', s.id).catch(() => (this.saveFailed = true));
  }
  create(name: string, eventId: string) {
    const s = { id: id(), name, eventId, position: (this.rows.at(-1)?.position ?? -1) + 1, used: Date.now() };
    const changes = this.rows.some((row) => row.id === this.placeholder.id)
      ? [change('session', this.placeholder.id, 'create', this.placeholder)]
      : [];
    this.rows = [...this.rows, s];
    this.select(s);
    this.persist(...changes, change('session', s.id, 'create', s));
  }
  move(id: string, targetId: string) {
    const from = this.rows.findIndex((row) => row.id === id);
    const to = this.rows.findIndex((row) => row.id === targetId);
    if (from < 0 || to < 0 || from === to) return;
    const ordered = [...this.rows];
    const [session] = ordered.splice(from, 1);
    ordered.splice(to, 0, session);
    const before = ordered[to - 1]?.position;
    const after = ordered[to + 1]?.position;
    const position =
      before === undefined ? after! - 1 : after === undefined ? before + 1 : (before + after) / 2;
    if (position > (before ?? -Infinity) && position < (after ?? Infinity)) {
      session.position = position;
      this.save(session, { position });
    } else {
      // Repeated drops into the same gap can exhaust floating-point precision.
      ordered.forEach((row, i) => {
        row.position = i;
        this.save(row, { position: i });
      });
    }
    this.rows = ordered;
  }
  remove(session: Session) {
    this.persist(change('session', session.id, 'delete'));
    this.rows = this.rows.filter((s) => s.id !== session.id);
    if (!this.rows.length) {
      this.placeholder = { ...this.placeholder, id: id(), eventId: session.eventId };
      this.rows = [this.placeholder];
    }
    if (this.activeId === session.id) this.select(this.rows.reduce((a, b) => (a.used > b.used ? a : b)));
  }
  rename(s: Session, name: string) {
    s.name = name;
    this.save(s, { name });
  }
  setEvent(s: Session, eventId: string) {
    s.eventId = eventId;
    this.save(s, { eventId });
  }
  async removeSolve(s: Solve) {
    try {
      await write(this.owner, change('solve', s.id, 'delete'));
      return true;
    } catch {
      this.saveFailed = true;
      return false;
    }
  }
  setPenalty(s: Solve, penalty: Penalty | undefined) {
    this.persist(change('solve', s.id, 'edit', { penalty: penalty ?? null }));
  }
  record(timeMs: number, scramble: string, eventId: string, penalty?: Penalty) {
    const solve: Solve = {
      id: id(),
      sessionId: this.activeId,
      timeMs,
      scramble,
      eventId,
      penalty,
      at: Date.now(),
    };
    this.solves = [solve, ...this.solves];
    void write(
      this.owner,
      change('session', solve.sessionId, 'create', this.active),
      change('solve', solve.id, 'create', solve),
    )
      .then(() => {
        if (this.owner === guest) account.guestSolve = true;
      })
      .catch(() => (this.saveFailed = true));
    return solve.id;
  }
}

import { events, defaultEvent } from './lib/events';
import { generateScramble } from './lib/generate-scramble';
import { generateInSecondSolver } from './lib/second-solver';
import { cachedEvents, saveScramble, takeScramble } from './lib/scramble-cache';

type ScrambleResult = { text: string; error?: never } | { error: true; text?: never };
type Solver = { generate: (event: string) => Promise<string>; busy: boolean };

const primary: Solver = { generate: generateScramble, busy: false };
const secondary: Solver = { generate: generateInSecondSolver, busy: false };
const solvers = [primary, secondary];
const waiting: Array<(solver: Solver) => void> = [];
const filling = new Map<string, Promise<void>>();
const failed = new Set<string>();
let preferred = defaultEvent.id;
let enabled = false;
let storageAvailable = true;
let timer: ReturnType<typeof setTimeout> | undefined;

function claim(solver: Solver) {
  solver.busy = true;
  return solver;
}

function nextSolver(): Promise<Solver> {
  const idle = solvers.find(solver => !solver.busy);
  return idle ? Promise.resolve(claim(idle)) : new Promise(resolve => waiting.push(resolve));
}

async function generate(solver: Solver, event: string): Promise<ScrambleResult> {
  try { return { text: await solver.generate(event) }; }
  catch (error) {
    if (solver === secondary) {
      // Older browsers may not support nesting the library's solver worker.
      solvers.splice(solvers.indexOf(secondary), 1);
      console.warn('Falling back to one scramble solver', error);
      return generate(await nextSolver(), event);
    }
    console.error('Scramble generation failed', error);
    return { error: true };
  } finally {
    solver.busy = false;
    if (solvers.includes(solver)) {
      const next = waiting.shift();
      if (next) next(claim(solver));
    }
    schedule();
  }
}

function schedule() {
  if (enabled && storageAvailable && timer === undefined && solvers.some(s => !s.busy)) {
    timer = setTimeout(() => { timer = undefined; void fill(); }, 100);
  }
}

async function fill() {
  try {
    const ready = await cachedEvents();
    if (!enabled) return;
    const slots = [preferred, preferred + '\u00001', preferred + '\u00002', ...events.map(e => e.id)];
    for (const solver of solvers) {
      if (solver.busy) continue;
      // Spread background searches across events, including while the active event refills.
      const slot = slots.find(key => {
        const event = key.split('\u0000')[0];
        return !ready.includes(key) && !filling.has(event) && !failed.has(event);
      });
      if (!slot) break;
      const event = slot.split('\u0000')[0];
      const done = generate(claim(solver), event).then(async result => {
        if (result.text !== undefined) await saveScramble(slot, result.text);
        else failed.add(event);
      }).catch(() => { storageAvailable = false; }).finally(() => {
        filling.delete(event);
        schedule();
      });
      filling.set(event, done);
    }
  } catch { storageAvailable = false; }
}

export function startScrambleCache() {
  enabled = true;
  schedule();
  return () => { enabled = false; clearTimeout(timer); timer = undefined; };
}

export async function prepareScramble(event: string): Promise<ScrambleResult> {
  preferred = event;
  try {
    if (storageAvailable) {
      try {
        let text = await takeScramble(event);
        const pending = filling.get(event);
        if (text === undefined && pending) {
          await pending;
          text = await takeScramble(event);
        }
        if (text !== undefined) return { text };
      } catch { storageAvailable = false; }
    }
    return await generate(await nextSolver(), event);
  } finally { schedule(); }
}

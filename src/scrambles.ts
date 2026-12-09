import { defaultEvent, events } from './lib/events.ts';
import { cachedEvents, saveScramble, takeScramble } from './lib/scramble-cache.ts';

type ScrambleResult = { text: string; error?: never } | { error: true; text?: never };
type Request = { event: string; resolve: (result: ScrambleResult) => void };

const waiting: Request[] = [];
const failed = new Set<string>();
let preferred = defaultEvent.id;
let enabled = false;
let storageAvailable = true;
let useFallback = false;
let running = false;
let scheduled = false;
let worker: Worker | undefined;

function stopWorker() {
  worker?.terminate();
  worker = undefined;
}

async function generate(event: string, background = false): Promise<ScrambleResult> {
  try {
    if (!useFallback) {
      try {
        worker ??= new Worker(new URL('./lib/scramble.worker.ts', import.meta.url), { type: 'module' });
        const solver = worker;
        return await new Promise<ScrambleResult>((resolve, reject) => {
          solver.onmessage = ({ data }) => {
            if (typeof data.text === 'string') resolve({ text: data.text });
            else reject(new Error(data.error));
          };
          solver.onerror = event => reject(new Error(event.message));
          solver.onmessageerror = () => reject(new Error('Unreadable solver reply'));
          solver.postMessage({ event });
        });
      } catch (error) {
        stopWorker();
        // Some browsers cannot start cubing.js's nested worker. Generate on demand there.
        console.warn('Switching to on-demand scramble generation', error);
        useFallback = true;
        if (background) return { error: true };
      }
    }
    const { generateScramble } = await import('./lib/generate-scramble.ts');
    return { text: await generateScramble(event) };
  } catch (error) {
    console.error('Scramble generation failed', error);
    return { error: true };
  }
}

async function take(event: string) {
  if (storageAvailable) {
    try { return await takeScramble(event); }
    catch { storageAvailable = false; }
  }
}

async function nextJob(): Promise<boolean> {
  const request = waiting.shift();
  if (request) {
    // A refill may have finished while this request waited for the solver.
    const text = await take(request.event);
    request.resolve(text === undefined ? await generate(request.event) : { text });
    return true;
  }
  if (!enabled || !storageAvailable || useFallback) return false;

  try {
    // Older caches can contain numbered spare slots. Consume those before refilling.
    const ready = new Set((await cachedEvents()).map(key => String(key).split('\u0000')[0]));
    if (waiting.length) return true;
    if (!enabled) return false;
    const event = [preferred, ...events.map(option => option.id)].find(id => !ready.has(id) && !failed.has(id));
    if (!event) return false;
    const result = await generate(event, true);
    if (result.text !== undefined) await saveScramble(event, result.text);
    else failed.add(event);
    return true;
  } catch {
    storageAvailable = false;
    return false;
  }
}

async function run() {
  if (running) return;
  running = true;
  try {
    let more: boolean;
    do {
      scheduled = false;
      // Recheck the shared cache under the lock so tabs don't generate the same slot.
      more = navigator.locks ? await navigator.locks.request('scramblr.solver', nextJob) : await nextJob();
    } while (more || scheduled || waiting.length);
  } finally {
    stopWorker();
    running = false;
  }
}

function schedule() {
  scheduled = true;
  void run();
}

export function startScrambleCache() {
  enabled = true;
  schedule();
  return () => { enabled = false; };
}

export async function prepareScramble(event: string): Promise<ScrambleResult> {
  preferred = event;
  const text = await take(event);
  if (text !== undefined) {
    schedule();
    return { text };
  }
  return new Promise(resolve => {
    waiting.unshift({ event, resolve });
    schedule();
  });
}
